import pg from 'pg';
import crypto from 'node:crypto';
import { hashPassword } from './backend/src/legacy/security/security.ts';
import { ROLE_PERMISSIONS } from './shared/rules.ts';
try {
const c=new pg.Client({connectionString:process.env.DATABASE_URL!,ssl:{rejectUnauthorized:false}});
await c.connect();
const hash=hashPassword('NouveauMotDePasse2026!');
const users=await c.query("select data from tb_staff_users");
const covered=new Set<string>();
for(const u of users.rows){const d=u.data; if(d.role==='ADMIN'&&Array.isArray(d.storeIds)) d.storeIds.forEach((x:string)=>covered.add(x));}
const stores=await c.query("select id,data from tb_stores");
let n=0;
for(const s of stores.rows){ if(covered.has(s.id)) continue;
 const uid='usr-'+crypto.randomUUID().slice(0,8); const st=s.data; const email=`admin.${st.slug||s.id.slice(0,6)}@techboutique.mg`;
 await c.query("insert into tb_staff_users(id,data) values($1,$2)",[uid,JSON.stringify({id:uid,name:`Admin ${st.name}`,email,role:'ADMIN',storeIds:[s.id],permissions:ROLE_PERMISSIONS.ADMIN,active:true,passwordHash:hash})]); n++;}
console.log('admins created:',n);
await c.end();
} catch(e){ console.error('ERR', e instanceof Error ? e.message : e); }
