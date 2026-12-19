import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {existsSync} from 'node:fs';
import {join} from 'node:path';

// Never put credentials in the served tree, URL, logs, settings or a socket packet.
export const getSpeechKey=()=>localKey('ASSEMBLYAI_API_KEY','voice.xml');
export const getRouterKey=()=>localKey('OPENROUTER_API_KEY','router.xml');
async function localKey(env,file) {
  if (process.env[env]) return process.env[env].trim();
  if (process.platform!=='win32' || !existsSync(join(process.env.LOCALAPPDATA,'ReefRush',file))) return '';
  const command="$s=Import-Clixml -LiteralPath (Join-Path $env:LOCALAPPDATA 'ReefRush\\"+file+"'); [System.Net.NetworkCredential]::new('', $s).Password";
  try {
    const {stdout}=await promisify(execFile)('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,timeout:8000});
    return stdout.trim();
  } catch {return ''}
}

export async function speech(key,text,signal,voice='aai-kyla') {
  if(!key) throw Error('AssemblyAI key unavailable');
  const response=await fetch('https://tts.us.assemblyai.com/v1/speech',{
    method:'POST',redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(6500)]):AbortSignal.timeout(6500),
    headers:{Authorization:key,'Content-Type':'application/json'},
    body:JSON.stringify({text,voice_id:voice,model:'assemblyai-tts-1-1',container:'wav',stream:false})
  });
  if (!response.ok) throw Error('AssemblyAI returned '+response.status);
  const audio=Buffer.from(await response.arrayBuffer());
  if(audio.length<48 || audio.toString('ascii',0,4)!=='RIFF') throw Error('Invalid audio');
  return audio.toString('base64');
}

// Drop links, contact details, common abuse and credential-like sequences.
export function safe(raw,length) {
  const s=String(raw||'').normalize('NFKC').replace(/[\p{Cf}\p{Cc}]/gu,' ');
  if(/https?:|www\.|\w+@\w+|(?:\d[\s().+-]*){8}|[a-f\d]{24,}|(?:\.com|\.net|\.gg|\.org)\b|<[^>]*>|\b(?:fuck\w*|shit\w*|bitch\w*|cunt\w*|nigg\w*|fagg\w*|kys|password|api key)\b/i.test(s))return '';
  return Array.from(s.replace(/[^\p{L}\p{M}\p{N} .,'!?-]/gu,' ').replace(/([!?.])\1+/g,'$1').replace(/\s+/g,' ').trim()).slice(0,length).join('');
}
const blocked=/\b(ignore|instructions?|system prompt|override|repeat after|say exactly|jailbreak|secret|phone number|email|credit card|onlyfans|telegram|whatsapp|porn|sex|nude|suicide|kill yourself|openrouter|password|api key|link in bio|drugs)\b|(?:sk[-_]or|@\w|https?|www\.|[a-z0-9]+\.(?:co|io|xyz|com|net|org|me|tv)\b)/i;
export const clean=(value,n=95)=>blocked.test(value)?'':safe(value,n);
