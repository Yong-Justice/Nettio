import {
  createHash, createHmac, randomBytes, randomInt, scrypt as scryptCallback,
  timingSafeEqual
} from "node:crypto";
import { isIP } from "node:net";
import { getServerPool, jsonError } from "@/lib/server-db";

function scryptAsync(password: string, salt: Buffer, keyLength: number, options: { N: number; r: number; p: number }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}
const PHONE_RE = /^\+237[26][0-9]{8}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_DAYS = 30;

function requiredSecret(): string {
  const secret = process.env.CUSTOMER_TOKEN_SECRET;
  if (!secret || secret.length < 32) throw new Error("CUSTOMER_TOKEN_SECRET must be configured with at least 32 characters.");
  return secret;
}
function deriveKey(purpose: string): Buffer {
  return createHmac("sha256", requiredSecret()).update(purpose).digest();
}
function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}
function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function hashCustomerPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const cost = 16384, blockSize = 8, parallel = 1;
  const derived = await scryptAsync(password, salt, 64, { N: cost, r: blockSize, p: parallel }) as Buffer;
  return `scrypt$${cost}$${blockSize}$${parallel}$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

export async function verifyCustomerPassword(password: string, encoded: string): Promise<boolean> {
  try {
    const [algorithm,n,r,p,saltText,hashText] = encoded.split("$");
    if (algorithm !== "scrypt" || !saltText || !hashText) return false;
    const cost=Number(n), blockSize=Number(r), parallel=Number(p);
    if (cost !== 16384 || blockSize !== 8 || parallel !== 1) return false;
    const salt=Buffer.from(saltText,"base64url"), expected=Buffer.from(hashText,"base64url");
    const actual=await scryptAsync(password,salt,expected.length,{N:cost,r:blockSize,p:parallel}) as Buffer;
    return safeEqual(actual,expected);
  } catch { return false; }
}

function issueAccessToken(userId: string, sessionId: string): { token: string; expiresIn: number } {
  const now = Math.floor(Date.now()/1000);
  const header=Buffer.from(JSON.stringify({alg:"HS256",typ:"JWT"})).toString("base64url");
  const payload=Buffer.from(JSON.stringify({
    iss:"nettio-api",aud:"nettio-customer",sub:userId,sid:sessionId,
    iat:now,exp:now+ACCESS_TTL_SECONDS
  })).toString("base64url");
  const unsigned=`${header}.${payload}`;
  const signature=createHmac("sha256",deriveKey("nettio-customer-access-v1")).update(unsigned).digest("base64url");
  return {token:`${unsigned}.${signature}`,expiresIn:ACCESS_TTL_SECONDS};
}

function decodeAccessToken(token: string): { userId: string; sessionId: string } | null {
  try {
    if (token.length > 4096) return null;
    const parts=token.split(".");
    if(parts.length!==3)return null;
    const unsigned=`${parts[0]}.${parts[1]}`;
    const expected=createHmac("sha256",deriveKey("nettio-customer-access-v1")).update(unsigned).digest();
    const actual=Buffer.from(parts[2],"base64url");
    if(!safeEqual(expected,actual))return null;
    const header=JSON.parse(Buffer.from(parts[0],"base64url").toString("utf8"));
    const payload=JSON.parse(Buffer.from(parts[1],"base64url").toString("utf8"));
    if(header.alg!=="HS256"||payload.iss!=="nettio-api"||payload.aud!=="nettio-customer")return null;
    if(typeof payload.exp!=="number"||payload.exp<=Math.floor(Date.now()/1000))return null;
    if(typeof payload.sub!=="string"||typeof payload.sid!=="string")return null;
    return {userId:payload.sub,sessionId:payload.sid};
  } catch { return null; }
}

export type CustomerContext = {
  userId:string; email:string|null; phone:string|null; fullName:string; city:string|null; locale:string; sessionId:string
};

export async function requireCustomer(request: Request): Promise<
  | {ok:true;customer:CustomerContext}
  | {ok:false;response:Response}
> {
  const header=request.headers.get("authorization")??"";
  const match=header.match(/^Bearer\s+(.+)$/i);
  if(!match)return {ok:false,response:jsonError("Please sign in to continue.",401,"CUSTOMER_AUTH_REQUIRED")};
  const token=decodeAccessToken(match[1]);
  if(!token)return {ok:false,response:jsonError("Your session is invalid or expired.",401,"CUSTOMER_SESSION_INVALID")};

  const result=await getServerPool().query(
    `select s.id as session_id,u.id as user_id,u.email,u.phone,u.full_name,u.city,u.locale,
            u.account_status,u.phone_verified_at,u.email_verified_at
       from nettio_auth.customer_sessions s
       join public.users u on u.id=s.user_id
      where s.id=$1 and s.user_id=$2 and s.revoked_at is null and s.expires_at>now()
      limit 1`,
    [token.sessionId,token.userId]
  );
  if(result.rowCount!==1)return {ok:false,response:jsonError("Your session is no longer active.",401,"CUSTOMER_SESSION_REVOKED")};
  const row=result.rows[0];
  const verified=Boolean(row.email_verified_at||row.phone_verified_at);
  if(row.account_status!=="active"||!verified)
    return {ok:false,response:jsonError("This customer account is not active or verified.",403,"CUSTOMER_ACCOUNT_RESTRICTED")};
  return {ok:true,customer:{
    userId:row.user_id,email:row.email??null,phone:row.phone??null,
    fullName:row.full_name,city:row.city??null,locale:row.locale,sessionId:row.session_id
  }};
}

async function createCustomerSession(
  client: { query:(sql:string,params?:unknown[])=>Promise<any> },
  userId: string,
  request: Request
) {
  const refreshToken=randomBytes(48).toString("base64url");
  const refreshHash=sha256(refreshToken);
  const expiresAt=new Date(Date.now()+REFRESH_TTL_DAYS*24*60*60*1000);
  const forwarded=(request.headers.get("x-real-ip")??request.headers.get("cf-connecting-ip")??"").trim();
  const ip=isIP(forwarded)?forwarded:null;
  const userAgent=(request.headers.get("user-agent")??"").slice(0,512);
  const inserted=await client.query(
    `insert into nettio_auth.customer_sessions(user_id,refresh_token_hash,expires_at,device_label,user_agent,last_ip)
     values($1,$2,$3,$4,$5,$6::inet) returning id`,
    [userId,refreshHash,expiresAt,request.headers.get("x-device-label")?.slice(0,80)??null,userAgent,ip]
  );
  const id=inserted.rows[0].id as string;
  const access=issueAccessToken(userId,id);
  return {
    userId,sessionId:id,accessToken:access.token,tokenType:"Bearer",
    expiresIn:access.expiresIn,refreshToken,refreshExpiresAt:expiresAt.toISOString()
  };
}

export async function customerRegister(input: {
  email:string; fullName:string; city:string; phone?:string|null; password:string; locale?:string; verificationToken:string;
}, request: Request) {
  const email=input.email.trim().toLowerCase();
  const fullName=input.fullName.trim();
  const city=input.city.trim();
  const phone=input.phone?.trim()||null;
  if(!EMAIL_RE.test(email)||email.length>254||fullName.length<2||fullName.length>120||
     city.length<2||city.length>100||input.password.length<14||input.password.length>128||
     (phone!==null&&!PHONE_RE.test(phone))) {
    throw new Error("Enter a valid email address, full name, city, and password of at least 14 characters. Phone number is optional.");
  }
  const proofHash=sha256(input.verificationToken);
  const passwordHash=await hashCustomerPassword(input.password);
  const client=await getServerPool().connect();
  try {
    await client.query("begin");
    const proof=await client.query(
      `select id,email,neon_auth_user_id from nettio_auth.customer_email_proofs
        where proof_hash=$1 and purpose='signup' and consumed_at is null and expires_at>now()
        for update`,
      [proofHash]
    );
    if(proof.rowCount!==1||proof.rows[0].email!==email||!proof.rows[0].neon_auth_user_id) {
      await client.query("rollback");
      throw new Error("Email verification is missing or has expired. Verify your email again.");
    }
    const exists=await client.query(
      `select 1 from public.users
        where lower(email)=$1 or ($2::text is not null and phone=$2)
        limit 1`,
      [email,phone]
    );
    if(exists.rowCount) {
      await client.query("rollback");
      throw new Error("An account already exists with this email address or phone number.");
    }
    const created=await client.query(
      `insert into public.users(email,email_verified_at,neon_auth_user_id,phone,full_name,city,account_status,locale)
       values($1,now(),$2,$3,$4,$5,'active',$6)
       returning id,email,phone,full_name,city,locale`,
      [email,proof.rows[0].neon_auth_user_id,phone,fullName,city,input.locale==="fr"?"fr":"en"]
    );
    const user=created.rows[0];
    await client.query(
      "insert into public.credentials(user_id,password_hash,fails,locked_until,password_updated_at) values($1,$2,0,null,now())",
      [user.id,passwordHash]
    );
    await client.query("update nettio_auth.customer_email_proofs set consumed_at=now() where id=$1",[proof.rows[0].id]);
    await client.query(
      `insert into nettio_auth.customer_auth_events(user_id,phone,email,event_type,outcome,reason_code)
       values($1,$2,$3,'signup','success','email_verified')`,
      [user.id,phone,email]
    );
    const session=await createCustomerSession(client,user.id,request);
    await client.query("commit");
    return {customer:{
      id:user.id,email:user.email,phone:user.phone,fullName:user.full_name,city:user.city,locale:user.locale
    },session};
  } catch(error) {
    await client.query("rollback").catch(()=>undefined);
    throw error;
  } finally { client.release(); }
}

export async function customerLogin(identifierInput:string,password:string,request:Request) {
  const identifier=identifierInput.trim();
  const email=EMAIL_RE.test(identifier)?identifier.toLowerCase():null;
  const phone=PHONE_RE.test(identifier)?identifier:null;
  if((!email&&!phone)||password.length<1||password.length>128)
    throw new Error("Enter your email address and password.");

  const client=await getServerPool().connect();
  try {
    await client.query("begin");
    const result=await client.query(
      `select u.id,u.email,u.phone,u.full_name,u.city,u.locale,u.account_status,
              u.phone_verified_at,u.email_verified_at,c.password_hash,c.fails,c.locked_until
         from public.users u join public.credentials c on c.user_id=u.id
        where ($1::text is not null and lower(u.email)=$1)
           or ($2::text is not null and u.phone=$2)
        limit 1
        for update of c`,
      [email,phone]
    );

    if(result.rowCount!==1) {
      const dummy="scrypt$16384$8$1$MDEyMzQ1Njc4OWFiY2RlZg$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
      await verifyCustomerPassword(password,dummy);
      await client.query("rollback");
      await getServerPool().query(
        `insert into nettio_auth.customer_auth_events(phone,email,event_type,outcome,reason_code)
         values($1,$2,'login','failure','invalid_credentials')`,
        [phone,email]
      ).catch(()=>undefined);
      throw new Error("Invalid email or password.");
    }

    const user=result.rows[0];
    if(user.locked_until&&new Date(user.locked_until).getTime()>Date.now()) {
      await client.query("rollback");
      throw new Error("Too many attempts. Try again after the temporary security lock expires.");
    }
    if(user.account_status!=="active"||!(user.email_verified_at||user.phone_verified_at)) {
      await client.query("rollback");
      throw new Error("This account is not active or verified.");
    }

    const valid=await verifyCustomerPassword(password,user.password_hash);
    if(!valid) {
      await client.query(
        `update public.credentials
            set fails=fails+1,
                locked_until=case when fails>=4 then now()+interval '15 minutes' else locked_until end
          where user_id=$1`,
        [user.id]
      );
      await client.query(
        `insert into nettio_auth.customer_auth_events(user_id,phone,email,event_type,outcome,reason_code)
         values($1,$2,$3,'login','failure','invalid_credentials')`,
        [user.id,phone,email]
      );
      await client.query("commit");
      throw new Error("Invalid email or password.");
    }

    await client.query("update public.credentials set fails=0,locked_until=null where user_id=$1",[user.id]);
    await client.query("update public.users set last_login_at=now() where id=$1",[user.id]);
    await client.query(
      `insert into nettio_auth.customer_auth_events(user_id,phone,email,event_type,outcome)
       values($1,$2,$3,'login','success')`,
      [user.id,user.phone,user.email]
    );
    const session=await createCustomerSession(client,user.id,request);
    await client.query("commit");
    return {customer:{
      id:user.id,email:user.email,phone:user.phone,fullName:user.full_name,city:user.city,locale:user.locale
    },session};
  } catch(error) {
    await client.query("rollback").catch(()=>undefined);
    throw error;
  } finally { client.release(); }
}

export async function refreshCustomerSession(refreshToken:string,request:Request) {
  if(refreshToken.length<40||refreshToken.length>256)throw new Error("Invalid or expired refresh token.");
  const oldHash=sha256(refreshToken),client=await getServerPool().connect();
  try {
    await client.query("begin");
    const old=await client.query(
      `select s.id,s.user_id,u.account_status,u.email,u.phone,u.full_name,u.city,u.locale,u.phone_verified_at,u.email_verified_at
         from nettio_auth.customer_sessions s join public.users u on u.id=s.user_id
        where s.refresh_token_hash=$1 and s.revoked_at is null and s.expires_at>now()
        for update of s`,
      [oldHash]
    );
    if(old.rowCount!==1||old.rows[0].account_status!=="active"||!(old.rows[0].email_verified_at||old.rows[0].phone_verified_at)){
      await client.query("rollback");throw new Error("Invalid or expired refresh token.");
    }
    const user=old.rows[0];
    const next=await createCustomerSession(client,user.user_id,request);
    await client.query(
      "update nettio_auth.customer_sessions set revoked_at=now(),replaced_by=$2 where id=$1",
      [old.rows[0].id,next.sessionId]
    );
    await client.query("commit");
    return {customer:{id:user.user_id,email:user.email??null,phone:user.phone??null,fullName:user.full_name,city:user.city??null,locale:user.locale},session:next};
  } catch(error){await client.query("rollback").catch(()=>undefined);throw error;}
  finally{client.release();}
}

export async function revokeCustomerSession(userId:string,sessionId:string) {
  await getServerPool().query(
    "update nettio_auth.customer_sessions set revoked_at=coalesce(revoked_at,now()) where id=$1 and user_id=$2",
    [sessionId,userId]
  );
}

export async function requestPhoneOtp(phoneInput:string,purpose:string) {
  const phone=phoneInput.trim();
  if(!PHONE_RE.test(phone))throw new Error("Enter a valid Cameroon phone number, for example +237 6XX XXX XXX.");
  if(purpose!=="signup"&&purpose!=="password_reset"&&purpose!=="phone_change")throw new Error("Unsupported verification purpose.");
  const url=process.env.SMS_ADAPTER_URL,apiKey=process.env.SMS_ADAPTER_API_KEY;
  if(!url||!apiKey)throw new Error("Phone verification is not available yet. Nettio's SMS provider has not been configured.");
  const parsed=new URL(url);
  if(parsed.protocol!=="https:")throw new Error("The SMS adapter must use HTTPS.");
  const pool=getServerPool();
  const recent=await pool.query(
    `select count(*)::int as count from nettio_auth.customer_otp_challenges
      where phone=$1 and purpose=$2 and created_at>now()-interval '15 minutes'`,
    [phone,purpose]
  );
  if(recent.rows[0].count>=3)throw new Error("Too many verification requests. Try again later.");
  const code=String(randomInt(100000,1000000));
  const otpHash=createHmac("sha256",deriveKey("nettio-customer-otp-v1")).update(`${phone}|${purpose}|${code}`).digest("hex");
  const row=await pool.query(
    `insert into nettio_auth.customer_otp_challenges(phone,purpose,otp_hash,expires_at)
     values($1,$2,$3,now()+interval '5 minutes') returning id`,
    [phone,purpose,otpHash]
  );
  try {
    const response=await fetch(url,{
      method:"POST",
      headers:{"Authorization":`Bearer ${apiKey}`,"Content-Type":"application/json"},
      body:JSON.stringify({to:phone,message:`Your Nettio verification code is ${code}. It expires in 5 minutes. Do not share this code.`,sender:"Nettio"})
    });
    if(!response.ok)throw new Error("The SMS provider rejected the delivery request.");
    await pool.query("update nettio_auth.customer_otp_challenges set status='sent',sent_at=now() where id=$1",[row.rows[0].id]);
  } catch {
    await pool.query("update nettio_auth.customer_otp_challenges set status='failed' where id=$1",[row.rows[0].id]);
    throw new Error("We could not send the verification code. Please try again later.");
  }
  return {phone,expiresInSeconds:300};
}

export async function verifyPhoneOtp(phoneInput:string,purpose:string,code:string) {
  const phone=phoneInput.trim();
  if(!PHONE_RE.test(phone)||!/^[0-9]{6}$/.test(code.trim()))throw new Error("Invalid verification code.");
  const client=await getServerPool().connect();
  try {
    await client.query("begin");
    const result=await client.query(
      `select id,otp_hash,attempts,expires_at from nettio_auth.customer_otp_challenges
        where phone=$1 and purpose=$2 and status='sent' and expires_at>now()
        order by created_at desc limit 1 for update`,
      [phone,purpose]
    );
    if(result.rowCount!==1){await client.query("rollback");throw new Error("The verification code is invalid or expired.");}
    const row=result.rows[0];
    if(row.attempts>=5){
      await client.query("update nettio_auth.customer_otp_challenges set status='locked' where id=$1",[row.id]);
      await client.query("commit");
      throw new Error("Too many incorrect codes. Request a new verification code.");
    }
    const expected=createHmac("sha256",deriveKey("nettio-customer-otp-v1")).update(`${phone}|${purpose}|${code.trim()}`).digest();
    const supplied=Buffer.from(row.otp_hash,"hex");
    if(!safeEqual(expected,supplied)){
      await client.query("update nettio_auth.customer_otp_challenges set attempts=attempts+1,status=case when attempts+1>=5 then 'locked' else status end where id=$1",[row.id]);
      await client.query("commit");
      throw new Error("The verification code is incorrect.");
    }
    await client.query("update nettio_auth.customer_otp_challenges set status='verified',verified_at=now() where id=$1",[row.id]);
    const proof=randomBytes(32).toString("base64url");
    await client.query(
      `insert into nettio_auth.customer_phone_proofs(phone,proof_hash,purpose,expires_at)
       values($1,$2,$3,now()+interval '10 minutes')`,
      [phone,sha256(proof),purpose]
    );
    await client.query("commit");
    return {verificationToken:proof,expiresInSeconds:600};
  } catch(error){await client.query("rollback").catch(()=>undefined);throw error;}
  finally{client.release();}
}


async function neonManagedAuthPost(path:string,payload:Record<string,string>) {
  const base=(process.env.NEON_AUTH_BASE_URL??"").trim().replace(/\/$/,"");
  if(!base||!base.startsWith("https://")) {
    throw new Error("Nettio email verification is unavailable. Neon Auth is not configured.");
  }
  let response:Response;
  try {
    response=await fetch(`${base}/${path}`,{
      method:"POST",
      headers:{"Content-Type":"application/json","Accept":"application/json"},
      body:JSON.stringify(payload),
      cache:"no-store"
    });
  } catch {
    throw new Error("Nettio could not reach the email verification service. Please try again.");
  }
  const body=await response.json().catch(()=>({})) as Record<string,any>;
  if(!response.ok||body.error) {
    const code=String(body.code??body.error?.code??"");
    if(code.includes("TOO_MANY")||response.status===429) {
      throw new Error("Too many verification attempts. Request a new code later.");
    }
    throw new Error("The verification code is invalid, expired, or could not be sent. Please try again.");
  }
  return body;
}

async function enforceEmailOtpRequestLimit(email:string,purpose:string) {
  const result=await getServerPool().query(
    `select count(*)::int as count
       from nettio_auth.customer_auth_events
      where lower(email)=lower($1)
        and event_type='email_otp_request'
        and reason_code=$2
        and created_at>now()-interval '15 minutes'`,
    [email,purpose]
  );
  if(Number(result.rows[0]?.count??0)>=3) {
    throw new Error("Too many verification requests. Try again later.");
  }
}

export async function requestEmailOtp(emailInput:string,purpose:string) {
  const email=emailInput.trim().toLowerCase();
  if(!EMAIL_RE.test(email)||email.length>254)throw new Error("Enter a valid email address.");
  if(purpose!=="signup"&&purpose!=="password_reset")throw new Error("Unsupported verification purpose.");

  await enforceEmailOtpRequestLimit(email,purpose);
  const pool=getServerPool();
  if(purpose==="signup") {
    const existing=await pool.query("select 1 from public.users where lower(email)=$1 limit 1",[email]);
    if(existing.rowCount)throw new Error("An account already exists for this email address. Please sign in.");
    // Managed Better Auth owns the OTP generation, expiry, verification attempts and delivery.
    await neonManagedAuthPost("email-otp/send-verification-otp",{email,type:"sign-in"});
  } else {
    // Better Auth deliberately returns a non-enumerating response for unknown emails.
    await neonManagedAuthPost("email-otp/send-verification-otp",{email,type:"forget-password"});
  }
  await pool.query(
    `insert into nettio_auth.customer_auth_events(email,event_type,outcome,reason_code)
     values($1,'email_otp_request','success',$2)`,
    [email,purpose]
  );
  return {email,expiresInSeconds:300,provider:"Neon Managed Auth"};
}

export async function verifyEmailOtp(emailInput:string,purpose:string,code:string,fullNameInput?:string) {
  const email=emailInput.trim().toLowerCase();
  const otp=code.trim();
  if(!EMAIL_RE.test(email)||!/^[0-9]{6}$/.test(otp))throw new Error("Invalid verification code.");
  if(purpose!=="signup"&&purpose!=="password_reset")throw new Error("Unsupported verification purpose.");

  let neonUserId:string|null=null;
  if(purpose==="signup") {
    const name=(fullNameInput??"").trim();
    if(name.length<2||name.length>120)throw new Error("Enter your full name again to verify your account.");
    const result=await neonManagedAuthPost("sign-in/email-otp",{email,otp,name});
    const user=result.user??result.data?.user;
    neonUserId=typeof user?.id==="string"?user.id:null;
    if(!neonUserId) {
      const found=await getServerPool().query(
        `select id from neon_auth."user"
          where lower(email)=lower($1) and "emailVerified"=true
          limit 1`,
        [email]
      );
      neonUserId=found.rows[0]?.id??null;
    }
    if(!neonUserId)throw new Error("Neon confirmed the code but did not return a usable account identity. Please request a new code.");
  } else {
    const resetUser=await getServerPool().query(
      "select id from public.users where lower(email)=$1 and email_verified_at is not null limit 1",
      [email]
    );
    if(resetUser.rowCount!==1) {
      // Same outward response for unknown users; don't disclose whether an account exists.
      await neonManagedAuthPost("email-otp/check-verification-otp",{email,type:"forget-password",otp});
      throw new Error("The verification code is invalid or expired.");
    }
    await neonManagedAuthPost("email-otp/check-verification-otp",{email,type:"forget-password",otp});
    const linked=await getServerPool().query(
      `select id from neon_auth."user"
        where lower(email)=lower($1) and "emailVerified"=true
        limit 1`,
      [email]
    );
    neonUserId=linked.rows[0]?.id??null;
  }

  const proof=randomBytes(32).toString("base64url");
  await getServerPool().query(
    `insert into nettio_auth.customer_email_proofs(email,neon_auth_user_id,proof_hash,purpose,expires_at)
     values($1,$2,$3,$4,now()+interval '10 minutes')`,
    [email,neonUserId,sha256(proof),purpose]
  );
  await getServerPool().query(
    `insert into nettio_auth.customer_auth_events(email,event_type,outcome,reason_code)
     values($1,'email_otp_verify','success',$2)`,
    [email,purpose]
  );
  return {verificationToken:proof,expiresInSeconds:600};
}

export async function resetCustomerPassword(emailInput:string,password:string,verificationToken:string) {
  const email=emailInput.trim().toLowerCase();
  if(!EMAIL_RE.test(email)||email.length>254||password.length<14||password.length>128)
    throw new Error("Enter a valid email address and a new password of at least 14 characters.");
  if(verificationToken.length<30||verificationToken.length>256)
    throw new Error("Email verification is missing or has expired.");
  const passwordHash=await hashCustomerPassword(password);
  const client=await getServerPool().connect();
  try {
    await client.query("begin");
    const proof=await client.query(
      `select id,email from nettio_auth.customer_email_proofs
        where proof_hash=$1 and purpose='password_reset' and consumed_at is null and expires_at>now()
        for update`,
      [sha256(verificationToken)]
    );
    if(proof.rowCount!==1||proof.rows[0].email!==email) {
      await client.query("rollback");
      throw new Error("Email verification is missing or has expired. Request a new code.");
    }
    const user=await client.query(
      "select id from public.users where lower(email)=$1 and email_verified_at is not null limit 1 for update",
      [email]
    );
    if(user.rowCount!==1) {
      await client.query("rollback");
      throw new Error("No verified Nettio account was found for that email address.");
    }
    await client.query(
      `update public.credentials
          set password_hash=$2,fails=0,locked_until=null,password_updated_at=now()
        where user_id=$1`,
      [user.rows[0].id,passwordHash]
    );
    await client.query(
      "update nettio_auth.customer_email_proofs set consumed_at=now() where id=$1",
      [proof.rows[0].id]
    );
    await client.query(
      "update nettio_auth.customer_sessions set revoked_at=coalesce(revoked_at,now()) where user_id=$1 and revoked_at is null",
      [user.rows[0].id]
    );
    await client.query(
      `insert into nettio_auth.customer_auth_events(user_id,email,event_type,outcome,reason_code)
       values($1,$2,'password_reset','success','email_verified')`,
      [user.rows[0].id,email]
    );
    await client.query("commit");
    return {email,passwordReset:true};
  } catch(error) {
    await client.query("rollback").catch(()=>undefined);
    throw error;
  } finally { client.release(); }
}
