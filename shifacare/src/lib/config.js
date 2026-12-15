export const CLINIC={name:'ShifaCare Family Clinic',city:'Islamabad',today:'',now:'',timezone:'Asia/Karachi',slotMinutes:30};
// Demo login hints are public fictional account labels, not authorization data.
export const DEMO_ACCOUNTS=[['reception','Reception','admin'],['bilal','Bilal Hassan','patient'],['usama','Usama Tariq','patient'],['rabia','Rabia Anwar','patient'],['hira','Hira Siddiqui','patient']].map(([id,name,role])=>({id,name,role,email:`${id}@shifacare.example`}));
export const USERS=[];
export const DOCTORS=[];
export const doctor=id=>DOCTORS.find(d=>d.id===id);
export const user=id=>USERS.find(u=>u.id===id);
export function hydrate(data){Object.assign(CLINIC,data.clinic);DOCTORS.splice(0,DOCTORS.length,...data.doctors);USERS.splice(0,USERS.length,...data.users);}
export function clearDirectory(){USERS.splice(0);DOCTORS.splice(0);}
