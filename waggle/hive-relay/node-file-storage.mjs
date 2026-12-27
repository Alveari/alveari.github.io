import { open, readFile, rename, mkdir, chmod, unlink } from "node:fs/promises";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";

export class JsonFileCasStorage{
    constructor(path){this.path=path;this.lockPath=path+".lock";}
    async initialize(initial){
        await mkdir(dirname(this.path),{recursive:true,mode:0o700});
        try{const handle=await open(this.path,"wx",0o600);await handle.writeFile(JSON.stringify(initial,null,2)+"\n","utf8");await handle.sync();await handle.close();await chmod(this.path,0o600);return {created:true};}
        catch(error){if(error.code==="EEXIST")return {created:false};throw error;}
    }
    async read(){try{return JSON.parse(await readFile(this.path,"utf8"));}catch(error){if(error.code==="ENOENT")throw new Error("Journal does not exist; initialise an explicit path first.");throw error;}}
    async acquireLock(){
        await mkdir(dirname(this.path),{recursive:true,mode:0o700});
        for(let attempt=0;attempt<80;attempt++){
            try{return await open(this.lockPath,"wx",0o600);}catch(error){if(error.code!=="EEXIST")throw error;await new Promise(resolve=>setTimeout(resolve,15));}
        }
        throw new Error("Journal writer lock is busy; no write was attempted.");
    }
    async compareAndSwap(expectedRevision,next){
        const lock=await this.acquireLock();
        try{
            const current=await this.read();if(current.revision!==expectedRevision)return false;
            const temporary=join(dirname(this.path),`.${randomUUID()}.relay.tmp`),handle=await open(temporary,"wx",0o600);
            try{await handle.writeFile(JSON.stringify(next,null,2)+"\n","utf8");await handle.sync();}finally{await handle.close();}
            await rename(temporary,this.path);await chmod(this.path,0o600);
            try{const dir=await open(dirname(this.path),"r");await dir.sync();await dir.close();}catch{}
            return true;
        }finally{await lock.close();await unlink(this.lockPath).catch(()=>{});}
    }
}
