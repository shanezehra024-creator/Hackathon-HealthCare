import {seed,USERS,DEMO_PASSWORD} from './config.js';
export const KEY='shifacare-v1';export const SESSION='shifacare-session';
export function load(){try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&Array.isArray(s.appointments)&&Array.isArray(s.history)&&s.chats&&Number.isInteger(s.nextId))return s}catch{}const s=seed();save(s);return s}
export function save(s){localStorage.setItem(KEY,JSON.stringify(s));return s}
export function login(email,password){const u=USERS.find(x=>x.email===email.trim().toLowerCase());if(!u||password!==DEMO_PASSWORD)return null;localStorage.setItem(SESSION,u.id);return u}
export function currentUser(){return USERS.find(u=>u.id===localStorage.getItem(SESSION))||null}
export function logout(){localStorage.removeItem(SESSION)}
export const reset=()=>save(seed());
// Web Locks serializes participating tabs where supported. Not a server security boundary.
export const locked=fn=>navigator.locks?navigator.locks.request(KEY,fn):Promise.resolve().then(fn);
