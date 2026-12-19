import {photoHandler} from './handler.mjs';

const env=(key:string)=>Deno.env.get(key)||'';
Deno.serve(photoHandler({
 url:env('SUPABASE_URL'),
 service:JSON.parse(env('SUPABASE_SECRET_KEYS')||'{}').default
}));
