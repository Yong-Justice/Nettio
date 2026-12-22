import { requireCustomer } from "@/lib/customer-auth";
import { corsPreflight,getServerPool,jsonError,withCors } from "@/lib/server-db";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const types=["illegal_dumping","overflowing_bin","blocked_drain","litter","burning_waste","other"];
function validUuid(v:string){return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);}

export async function GET(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 const r=await getServerPool().query(
  `select id,report_type,title,description,address_text,latitude,longitude,status,referred_to,created_at,reviewed_at
     from public.environment_reports where reporter_id=$1 order by created_at desc limit 100`,
  [c.customer.userId]
 );
 return withCors(request,Response.json({data:r.rows,meta:{count:r.rowCount}}));
}
export async function POST(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid community report.",400,"INVALID_PAYLOAD"))}
 const type=String(b.report_type??""),title=String(b.title??"").trim(),description=String(b.description??"").trim(),
       address=String(b.address_text??"").trim(),area=b.service_area_id?String(b.service_area_id):null,
       lat=b.latitude==null?null:Number(b.latitude),lng=b.longitude==null?null:Number(b.longitude);
 if(!types.includes(type)||title.length<4||title.length>160||description.length>3000||address.length>500||
    (lat!==null&&(!Number.isFinite(lat)||lat < -90||lat > 90))||
    (lng!==null&&(!Number.isFinite(lng)||lng < -180||lng > 180))||
    (area!==null&&!validUuid(area))||(lat===null)!==(lng===null)||(!address&&lat===null))
  return withCors(request,jsonError("Provide a report type, title and a location by address or map coordinates.",400,"INVALID_REPORT"));
 const r=await getServerPool().query(
  `insert into public.environment_reports(reporter_id,report_type,title,description,address_text,latitude,longitude,service_area_id)
   values($1,$2,$3,$4,$5,$6,$7,$8)
   returning id,report_type,title,status,created_at`,
  [c.customer.userId,type,title,description||null,address||null,lat,lng,area]
 );
 return withCors(request,Response.json({data:r.rows[0],message:"Report received for review. Submission does not guarantee immediate cleanup."},{status:201}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
