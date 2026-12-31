#!/usr/bin/env node
import { JsonFileCasStorage } from "../waggle/hive-relay/node-file-storage.mjs";
import { DurableCoordinationJournal, relayJournalProfile } from "../waggle/hive-relay/governance.mjs";
import { open, readFile, unlink } from "node:fs/promises";

function parseArgs(args){const values={_:[]};for(let i=0;i<args.length;i++){const item=args[i];if(!item.startsWith("--")){values._.push(item);continue;}const key=item.slice(2);if(i+1>=args.length)throw new Error(`Missing value for --${key}.`);values[key.replaceAll("-","_")]=args[++i];}return values;}
function json(text,name){try{return JSON.parse(text);}catch{throw new Error(`${name} must be valid JSON.`);}}
function output(value){process.stdout.write(JSON.stringify(value,null,2)+"\n");}
async function copyNewFile(source,destination){if(!destination)throw new Error("Pass an explicit destination path.");const data=await readFile(source);let handle,created=false;try{handle=await open(destination,"wx",0o600);created=true;await handle.writeFile(data);await handle.sync();await handle.close();handle=null;}catch(error){if(handle)await handle.close();if(created)await unlink(destination).catch(()=>{});throw error;}}
async function main(){const args=parseArgs(process.argv.slice(2)),command=args._[0],path=args.file;if(!command)throw new Error("Commands: init, writer, append, replay, verify.");
    if(command==="init"){if(!path)throw new Error("Pass --file with an explicit path; no default store is created.");const store=new JsonFileCasStorage(path),result=await store.initialize({profile:relayJournalProfile,version:1,revision:0,writerEpoch:0,writerId:null,events:[]});output({path,...result});return;}
    if(!path)throw new Error("Pass --file with an explicit path.");const journal=new DurableCoordinationJournal(new JsonFileCasStorage(path));
    if(command==="writer"){output(await journal.acquireWriter(args.writer));return;}
    if(command==="append"){const token=json(args.token,"--token"),payload=json(args.payload??"{}","--payload"),evidenceRefs=json(args.evidence_refs??"[]","--evidence-refs");output(await journal.append({eventId:args.event_id,thread:args.thread,nativeMove:args.move,payload,evidenceRefs,causalRef:args.causal_ref??null},token));return;}
    if(command==="replay"||command==="verify"){output(await journal.recover());return;}
    if(command==="checkpoint"){const verified=await journal.recover();await copyNewFile(path,args.to);const copy=await new DurableCoordinationJournal(new JsonFileCasStorage(args.to)).recover();output({path:args.to,records:copy.events.length,headCommitment:copy.headCommitment,valid:verified.valid&&copy.valid});return;}
    if(command==="restore"){const source=args.from;if(!source)throw new Error("Pass an explicit --from snapshot path.");const verified=await new DurableCoordinationJournal(new JsonFileCasStorage(source)).recover();await copyNewFile(source,args.to);const restored=await new DurableCoordinationJournal(new JsonFileCasStorage(args.to)).recover();output({destination:args.to,records:restored.events.length,headCommitment:restored.headCommitment,valid:verified.valid&&restored.valid});return;}
    throw new Error(`Unknown command: ${command}`);
}
main().catch(error=>{process.stderr.write(JSON.stringify({error:error.message})+"\n");process.exitCode=1;});
