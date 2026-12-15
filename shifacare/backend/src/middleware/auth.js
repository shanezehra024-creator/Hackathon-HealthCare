import {request,rows,eq,HttpError} from '../services/supabase.js';
const secure=()=>process.env.NODE_ENV==='production';
const opts=()=>({httpOnly:true,secure:secure(),sameSite:'strict',path:'/api'});
export function cookies(req){return Object.fromEntries((req.headers.cookie||'').split(';').map(s=>s.trim().split(/=(.*)/s).slice(0,2)).filter(a=>a.length===2));}
export function setSession(res,s){res.cookie('sc_access',s.access_token,{...opts(),maxAge:(s.expires_in||3600)*1000});res.cookie('sc_refresh',s.refresh_token,{...opts(),maxAge:7*86400000});}
export function clearSession(res){res.clearCookie('sc_access',opts());res.clearCookie('sc_refresh',opts());}
export async function auth(req,res,next){try{const c=cookies(req);let token=c.sc_access;let u;if(token){try{u=await request('/auth/v1/user',{auth:true,token});}catch(e){if(e.status!==401)throw e;}}if(!u&&c.sc_refresh){const s=await request('/auth/v1/token?grant_type=refresh_token',{auth:true,method:'POST',body:{refresh_token:c.sc_refresh}});setSession(res,s);token=s.access_token;u=s.user;}if(!u)throw new HttpError(401,'Please sign in.');const [p]=await rows('profiles',{id:eq(u.id)});if(!p)throw new HttpError(403,'No authorized clinic profile.');req.actor=p;req.token=token;next();}catch(e){if(e.status===401)clearSession(res);next(e);}}
export const receptionist=(req,res,next)=>req.actor.role==='receptionist'?next():next(new HttpError(403,'Receptionist access required.'));
