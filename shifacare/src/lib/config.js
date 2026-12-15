export const CLINIC={name:'ShifaCare Family Clinic',city:'Islamabad',today:'2026-12-15',now:'09:00',timezone:'Asia/Karachi',slotMinutes:30};
export const USERS=[['reception','Reception','admin'],['bilal','Bilal Hassan','patient'],['usama','Usama Tariq','patient'],['rabia','Rabia Anwar','patient'],['hira','Hira Siddiqui','patient']].map(([id,name,role])=>({id,name,role,email:`${id}@shifacare.example`}));
export const DEMO_PASSWORD='Demo123!';
export const DOCTORS=[{id:'nadia',name:'Dr. Nadia Rehman',specialty:'General Physician',days:[1,2,3,4,5],hours:['10:00','13:00'],schedule:'Mon–Fri · 10 AM–1 PM',color:'blue'},{id:'kashif',name:'Dr. Kashif Mir',specialty:'Dentist',days:[1,3,5],hours:['15:00','18:00'],schedule:'Mon, Wed, Fri · 3–6 PM',color:'teal'},{id:'amna',name:'Dr. Amna Farooq',specialty:'Paediatrician',days:[2,4],hours:['11:00','14:00'],schedule:'Tue, Thu · 11 AM–2 PM',color:'violet'}];
export const doctor=id=>DOCTORS.find(d=>d.id===id);
export const user=id=>USERS.find(u=>u.id===id);
export const seed=()=>({appointments:[{id:'SC-1001',patient:'bilal',doctor:'nadia',date:'2026-12-17',time:'11:00',status:'BOOKED'},{id:'SC-1002',patient:'usama',doctor:'kashif',date:'2026-12-16',time:'16:00',status:'BOOKED'},{id:'SC-1003',patient:'rabia',doctor:'amna',date:'2026-12-17',time:'11:00',status:'BOOKED',reason:'For her child'}],history:[],chats:{},nextId:1004});
