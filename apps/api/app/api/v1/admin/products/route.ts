import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 const c=await requireStaff(request,"products.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid product.",400,"INVALID_PAYLOAD"))}
 const nameEn=String(b.name_en??"").trim(),nameFr=String(b.name_fr??"").trim(),category=String(b.category??"").trim(),price=Number(b.nettio_retail_price_xaf);
 if(nameEn.length<2||nameEn.length>160||nameFr.length<2||nameFr.length>160||category.length<2||category.length>80||!Number.isSafeInteger(price)||price<=0)
  return withCors(request,jsonError("Provide bilingual product names, category and a positive XAF retail price.",400,"INVALID_PRODUCT"));
 const r=await getServerPool().query(
  `insert into public.catalog_products(sku,name_en,name_fr,category,description_en,description_fr,nettio_retail_price_xaf,is_published)
   values($1,$2,$3,$4,$5,$6,$7,$8)
   returning id,sku,name_en,name_fr,category,nettio_retail_price_xaf,is_published,created_at`,
  [b.sku?String(b.sku).trim().slice(0,80):null,nameEn,nameFr,category,
   b.description_en?String(b.description_en).slice(0,2000):null,b.description_fr?String(b.description_fr).slice(0,2000):null,
   price,b.is_published===true]
 );
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"catalog_product.created",resourceType:"catalog_product",resourceId:r.rows[0].id,requestId:request.headers.get("x-request-id"),metadata:{sku:r.rows[0].sku,is_published:r.rows[0].is_published}});
 return withCors(request,Response.json({data:r.rows[0]},{status:201}));
}
export async function PATCH(request:Request){
 const c=await requireStaff(request,"products.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid product update.",400,"INVALID_PAYLOAD"))}
 const id=String(b.id??""),nameEn=String(b.name_en??"").trim(),nameFr=String(b.name_fr??"").trim(),category=String(b.category??"").trim(),price=Number(b.nettio_retail_price_xaf);
 if(!id||nameEn.length<2||nameFr.length<2||category.length<2||!Number.isSafeInteger(price)||price<=0)return withCors(request,jsonError("Product details or retail price are invalid.",400,"INVALID_PRODUCT"));
 const r=await getServerPool().query(
  `update public.catalog_products set name_en=$2,name_fr=$3,category=$4,description_en=$5,description_fr=$6,nettio_retail_price_xaf=$7,is_published=$8,updated_at=now()
    where id=$1 returning id,sku,name_en,name_fr,category,nettio_retail_price_xaf,is_published`,
  [id,nameEn,nameFr,category,b.description_en?String(b.description_en).slice(0,2000):null,b.description_fr?String(b.description_fr).slice(0,2000):null,price,b.is_published===true]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Product was not found.",404,"PRODUCT_NOT_FOUND"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"catalog_product.updated",resourceType:"catalog_product",resourceId:id,requestId:request.headers.get("x-request-id")});
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
