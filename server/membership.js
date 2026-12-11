import { randomBytes, createHash } from 'node:crypto';
import { authenticate } from './auth.js';
import { connectDatabase } from './database.js';
import { Household } from './access.js';
export const memberId = sub => createHash('sha256').update(sub).digest('hex');
export const digest = memberId;
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const validId=id=>/^[a-f\d]{24}$/i.test(id||'');
export function createMembershipHandlers({identify=authenticate,connect=connectDatabase,homes=Household,now=()=>new Date()}={}){
 async function run(req,kind){
  const user=await identify(req);if(!user)return json({error:'Authentication required.'},401);
  try{
   await connect();
   const body=req.method==='POST'?await req.json().catch(()=>null):{};
   if(!body)return json({error:'Enter valid request details.'},400);
   if(kind==='join'){
    if(req.method!=='POST')return json({error:'Method not allowed.'},405);
    if(!/^[a-f\d]{64}$/i.test(body.token||''))return json({error:'This invitation is invalid.'},400);
    const tokenHash=digest(body.token),active={tokenHash,status:'pending',expiresAt:{$gt:now()}};
    const filter={invitations:{$elemMatch:active}};
    const home=await homes.findOne(filter).lean();
    if(!home)return json({error:'This invitation has expired, was cancelled or was already accepted.'},410);
    if(body.action==='preview')return json({name:home.name,role:'caregiver'});
    if(body.action!=='accept')return json({error:'Choose an invitation action.'},400);
    if(home.members.some(m=>m.sub===user.sub))return json({error:'You already belong to this care space.'},409);
    const name=typeof body.name==='string'?body.name.trim().slice(0,80):'';
    if(!name)return json({error:'Enter your display name.'},400);
    const updated=await homes.findOneAndUpdate({...filter,_id:home._id,'members.sub':{$ne:user.sub}},{$push:{members:{sub:user.sub,role:'caregiver',name}},$set:{'invitations.$[invite].status':'accepted'}},{new:true,arrayFilters:[{'invite.tokenHash':tokenHash,'invite.status':'pending'}]});
    if(!updated)return json({error:'This invitation is no longer available.'},409);
    return json({householdId:String(home._id)});
   }
   const id=req.headers.get('x-household-id');
   if(!validId(id))return json({error:'Household access required.'},403);
   const home=await homes.findOne({_id:id,'members.sub':user.sub}).lean();
   const self=home?.members.find(m=>m.sub===user.sub);
   if(!self)return json({error:'Household access required.'},403);
   if(req.method==='GET'){
    return json({members:home.members.map(m=>({id:memberId(m.sub),you:m.sub===user.sub,name:m.name||(m.sub===user.sub?'You':m.role==='admin'?'Administrator':'Caregiver'),role:m.role,removable:self.role==='admin'&&m.role==='caregiver'&&m.sub!==home.ownerSub})),invitations:self.role==='admin'?(home.invitations||[]).filter(i=>i.status==='pending'&&new Date(i.expiresAt)>now()).map(i=>({id:String(i._id),label:i.label,expiresAt:i.expiresAt})):[]});
   }
   if(req.method!=='POST')return json({error:'Method not allowed.'},405);
   if(self.role!=='admin')return json({error:'Only administrators can manage members.'},403);
   if(body.action==='invite'){
    if((home.invitations||[]).filter(i=>i.status==='pending'&&new Date(i.expiresAt)>now()).length>=10)return json({error:'Cancel an existing invitation before creating another.'},409);
    const label=typeof body.label==='string'?body.label.trim().slice(0,80):'';
    if(!label)return json({error:'Enter a name for this invitation.'},400);
    const token=randomBytes(32).toString('hex'),expiresAt=new Date(now().getTime()+48*60*60*1000);
    // Only the hash persists. The single-use link is displayed once to its creator.
    const result=await homes.updateOne({_id:id,members:{$elemMatch:{sub:user.sub,role:'admin'}}},{$push:{invitations:{tokenHash:digest(token),status:'pending',label,expiresAt}}});
    if(!result.modifiedCount)return json({error:'Your membership has changed. Refresh and retry.'},403);
    return json({token,expiresAt},201);
   }
   if(body.action==='cancel'){
    if(!validId(body.invitationId))return json({error:'Invalid invitation.'},400);
    const result=await homes.updateOne({_id:id,members:{$elemMatch:{sub:user.sub,role:'admin'}}},{$set:{'invitations.$[invite].status':'cancelled'}},{arrayFilters:[{'invite._id':body.invitationId,'invite.status':'pending'}]});
    return result.modifiedCount?json({ok:true}):json({error:'Invitation is no longer pending.'},409);
   }
   if(body.action==='remove'){
    const target=home.members.find(m=>memberId(m.sub)===body.memberId);
    if(!target||target.role!=='caregiver'||target.sub===home.ownerSub||target.sub===user.sub)return json({error:'Only a caregiver can be removed. The owner must remain.'},400);
    const result=await homes.updateOne({_id:id,members:{$elemMatch:{sub:user.sub,role:'admin'}}},{$pull:{members:{sub:target.sub}}});
    return result.modifiedCount?json({ok:true}):json({error:'Membership has changed. Refresh and retry.'},409);
   }
   return json({error:'Unknown membership action.'},400);
  }catch{return json({error:'Unable to update membership. Please retry.'},503);}
 }
 return {members:req=>run(req,'members'),join:req=>run(req,'join')};
}
