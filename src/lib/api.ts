export class ApiError extends Error {constructor(message:string,public status:number){super(message);}}
export async function api<T>(path:string,body?:unknown):Promise<T> {
  const response=await fetch(path,{method:body===undefined?'GET':'POST',headers:body===undefined?undefined:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
  const result=await response.json();
  if(!response.ok) throw new ApiError(result.error??'連線失敗，請稍後重試。',response.status);
  return result as T;
}
export async function ensureSession() {await api('/api/session',{});}
