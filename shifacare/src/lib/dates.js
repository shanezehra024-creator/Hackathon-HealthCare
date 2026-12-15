import {CLINIC} from './config.js';
export const iso=d=>d.toISOString().slice(0,10);
export const asDate=s=>new Date(s+'T00:00:00Z');
export const addDays=(s,n)=>{const d=asDate(s);d.setUTCDate(d.getUTCDate()+n);return iso(d)};
export const weekday=s=>asDate(s).getUTCDay();
export const fullDate=s=>s?asDate(s).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}):'—';
export const shortDate=s=>s?asDate(s).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}):'—';
export const minutes=t=>{const [h,m]=t.split(':').map(Number);return h*60+m};
export const clock=n=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
export const timeLabel=t=>{if(!t)return '—';const [h,m]=t.split(':').map(Number);return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'AM':'PM'}`};
const names=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
export function extractDates(text,clinic=CLINIC){const t=text.toLowerCase();const found=[];const add=(date,index)=>{if(date&&!found.some(x=>x.index===index))found.push({date,index})};let m;
const re=/\b(\d{4}-\d{2}-\d{2})\b|\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(\d{4}))?\b|\b(day after tomorrow|parson|parso|tomorrow|kal|today|aaj|yesterday)\b|\b(next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|wed|thu|fri|sat)\b/g;
while((m=re.exec(t))){let d;if(m[1]){d=m[1];if(!Number.isFinite(+asDate(d))||iso(asDate(d))!==d)d=null}else if(m[2]){d=`${m[4]||clinic.today.slice(0,4)}-${String(months.indexOf(m[3].slice(0,3))+1).padStart(2,'0')}-${m[2].padStart(2,'0')}`;if(!Number.isFinite(+asDate(d))||iso(asDate(d))!==d)d=null}else if(m[5]){d=addDays(clinic.today,{'day after tomorrow':2,parson:2,parso:2,tomorrow:1,kal:1,today:0,aaj:0,yesterday:-1}[m[5]])}else{let target=names.findIndex(n=>n.startsWith(m[7]));let delta=(target-weekday(clinic.today)+7)%7;if(m[6]){const current=(weekday(clinic.today)+6)%7;const next=(target+6)%7;delta=7-current+next}d=addDays(clinic.today,delta)}add(d,m.index)}return found.sort((a,b)=>a.index-b.index).map(x=>x.date)}
export function extractTime(text,doc){const t=text.toLowerCase();let m=t.match(/\b(?:at\s+|around\s+|time\s+|baje\s+)(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\b/);if(!m)m=t.match(/\b(\d{1,2}):(\d{2})\s*(a\.?m\.?|p\.?m\.?)?\b/);if(!m)m=t.match(/\b(\d{1,2})\s*(am|pm|baje)\b/),m=m&&[m[0],m[1],undefined,m[2]==='baje'?undefined:m[2]];if(!m)m=t.match(/^\s*(\d{1,2})\s*(?:is fine|works|please|theek hai)?\s*$/);if(!m)return null;let h=Number(m[1]),min=Number(m[2]||0);const mer=m[3]?.[0];if(h>23||min>59||(mer&&(h<1||h>12)))return 'INVALID';if(mer==='p')h=h%12+12;else if(mer==='a')h=h%12;else if(h<12&&doc){const a=h*60+min,b=(h+12)*60+min;const start=minutes(doc.hours[0]),end=minutes(doc.hours[1]);if((a<start||a>=end)&&b>=start&&b<end)h+=12;}return clock(h*60+min)}
