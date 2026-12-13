// A renewed notice must never force acceptance merely to sign out.
// Keep the account-scoped encrypted outbox when consent prevents uploading it.
export async function prepareStudyForLogout(io:{requiresConsent:boolean;sync:()=>Promise<void>;preserve:()=>Promise<void>;isConsentError:(error:unknown)=>boolean}):Promise<boolean>{
 if(io.requiresConsent){await io.preserve();return true;}
 try{await io.sync();return false;}catch(error){
  if(!io.isConsentError(error))throw error;
  await io.preserve();return true;
 }
}
