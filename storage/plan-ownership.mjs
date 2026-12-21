const validId=id=>typeof id==='string'&&id.length>0&&id.length<=128;
export function assertPlanOwner(state,userId=null){
 if(state.accountOwner!==undefined&&!validId(state.accountOwner))throw Error('Invalid plan ownership. The saved plan has been preserved.');
 if(state.accountOwner&&state.accountOwner!==userId)throw Error('Sign in to the account linked to this plan before unlocking it.');
 return state;
}
export function linkPlanOwner(state,userId){
 if(!validId(userId))throw Error('Verified sign-in required');
 assertPlanOwner(state,userId);
 return {...structuredClone(state),accountOwner:userId};
}
export function preservePlanOwner(previous,next,userId){
 assertPlanOwner(previous,userId);
 if(next.accountOwner&&next.accountOwner!==previous.accountOwner)throw Error('Use explicit plan linking to change ownership');
 return previous.accountOwner?{...next,accountOwner:previous.accountOwner}:next;
}
