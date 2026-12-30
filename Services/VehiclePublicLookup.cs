using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.EntityFrameworkCore;
using MiniVehicle.Data;

namespace MiniVehicle.Services;

/// <summary>Minimal customer projection of the existing anonymous VIN lookup. No session, tenant grant or write.</summary>
public static class VehiclePublicLookup
{
    public const string Path="/api/v1/public/vin-lookup";
    public const string VinHeader="X-Vina-Public-Vin", RequestHeader="X-Vina-Public-Request";
    public sealed record Request(string Vin,string Id);
    public sealed record Record(string VinSuffix,string? Model,int? ModelYear,string? WarrantyEnd,int? OpenRecallRows);

    public static bool ValidVin(string? s)=>s is not null&&Regex.IsMatch(s,@"\A[A-HJ-NPR-Z0-9]{17}\z",RegexOptions.CultureInvariant);
    private static bool ValidRequestId(string? s)=>s is not null&&Regex.IsMatch(s,@"\A[a-f0-9]{32}\z",RegexOptions.CultureInvariant);
    public static bool Owns(PathString path)
    {
        if(path.StartsWithSegments(Path,StringComparison.OrdinalIgnoreCase))return true;
        try {return new PathString(Uri.UnescapeDataString(path.Value??"")).StartsWithSegments(Path,StringComparison.OrdinalIgnoreCase);}
        catch{return false;}
    }
    public static Request? Parse(HttpContext c)
    {
        var req=c.Request;var raw=c.Features.Get<IHttpRequestFeature>()?.RawTarget;
        if(req.Path.Value!=Path||req.QueryString.HasValue||raw!=Path||
           !HttpMethods.IsGet(req.Method)||req.Headers.ContainsKey("Authorization")||req.Headers.ContainsKey("X-Api-Key")||
           req.Headers[VinHeader].Count!=1||req.Headers[RequestHeader].Count!=1)return null;
        var vin=req.Headers[VinHeader][0];var id=req.Headers[RequestHeader][0];
        return ValidVin(vin)&&ValidRequestId(id)?new(vin!,id!):null;
    }

    // A VIN is unique only within an Org in the current schema. Never take the first global match.
    // One relational statement binds vehicle, Org, model and recall counts to the same record.
    public static async Task<Record?> ReadAsync(AppDbContext db,string vin,CancellationToken ct)
    {
        if(!ValidVin(vin))return null;
        var recalls=db.VehicleRecalls.IgnoreQueryFilters().AsNoTracking();
        var campaigns=db.Recalls.IgnoreQueryFilters().AsNoTracking();
        var matches=await db.Vehicles.IgnoreQueryFilters().AsNoTracking()
            .Where(v=>v.Vin.ToUpper()==vin).Take(2).Select(v=>new
            {
                v.Vin,v.OrgId,v.Model,v.ModelYear,v.WarrantyEnd,
                KnownOrg=db.Orgs.IgnoreQueryFilters().Any(o=>o.Id==v.OrgId),
                KnownModel=db.VehicleModels.IgnoreQueryFilters().Any(m=>m.OrgId==v.OrgId&&m.ModelName==v.Model),
                OpenRows=recalls.Count(r=>r.OrgId==v.OrgId&&r.Vin==v.Vin&&(r.Status=="Open"||r.Status=="Notified")&&
                    campaigns.Any(c=>c.Id==r.CampaignId&&c.OrgId==v.OrgId)),
                UncertainRows=recalls.Any(r=>r.OrgId==v.OrgId&&r.Vin.ToUpper()==vin&&
                    (r.Vin!=v.Vin||(r.Status!="Open"&&r.Status!="Notified"&&r.Status!="Done")||
                    !campaigns.Any(c=>c.Id==r.CampaignId&&c.OrgId==v.OrgId)))
            }).ToListAsync(ct);
        if(matches.Count!=1)return null;
        var row=matches[0];if(row.Vin!=vin||row.OrgId==Guid.Empty||!row.KnownOrg)return null;
        var model=row.KnownModel&&!string.IsNullOrWhiteSpace(row.Model)&&row.Model.Length<=80&&!row.Model.Any(char.IsControl)?row.Model:null;
        var year=row.ModelYear is >=1900 and <=2100?row.ModelYear:null;
        var warranty=row.WarrantyEnd is DateTime date&&date.Year is >=1900 and <=2100
            ?date.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture):null;
        return new(vin[^6..],model,year,warranty,row.UncertainRows?null:row.OpenRows);
    }

    public static async Task InvokeAsync(HttpContext c,RequestDelegate next)
    {
        if(!Owns(c.Request.Path)){await next(c);return;}
        c.Response.Headers.CacheControl="no-store, private, max-age=0";
        c.Response.Headers.Pragma="no-cache";
        c.Response.Headers["Surrogate-Control"]="no-store";
        c.Response.Headers["X-Content-Type-Options"]="nosniff";
        if(!HttpMethods.IsGet(c.Request.Method)){c.Response.StatusCode=405;return;}
        var request=Parse(c);
        if(request is null){c.Response.StatusCode=400;await c.Response.WriteAsJsonAsync(new{state="invalid"},c.RequestAborted);return;}
        try
        {
            var db=c.RequestServices.GetRequiredService<AppDbContext>();
            var record=await ReadAsync(db,request.Vin,c.RequestAborted);
            c.Response.StatusCode=record is null?404:200;
            await c.Response.WriteAsJsonAsync(new{requestId=request.Id,state=record is null?"unavailable":"record",record},c.RequestAborted);
        }
        catch(OperationCanceledException)when(c.RequestAborted.IsCancellationRequested){}
        catch(Exception)
        {
            if(!c.Response.HasStarted){c.Response.StatusCode=503;await c.Response.WriteAsJsonAsync(new{state="error"},c.RequestAborted);}
        }
    }
}
