import {spawn} from 'node:child_process';
// The script is constant. Viewer text is supplied only on stdin as plain text.
const script="$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SelectVoice('Microsoft David Desktop'); $s.Rate=1; $m=New-Object IO.MemoryStream; $s.SetOutputToWaveStream($m); $s.Speak([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine()))); $s.SetOutputToNull(); [Console]::Write([Convert]::ToBase64String($m.ToArray())); $s.Dispose(); $m.Dispose()";
export function applicant(text,signal,officer=false){
  return new Promise((resolve,reject)=>{
    if(process.platform!=='win32')return reject(Error('Local voice unavailable'));
    const source=officer?script.replace('Microsoft David Desktop','Microsoft Zira Desktop'):script;
    const p=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',source],{windowsHide:true,signal,timeout:2600});
    let bytes='';
    p.stdout.on('data',b=>{bytes+=b});
    p.on('error',reject);p.stdin.on('error',reject);
    p.stdin.end(Buffer.from(text).toString('base64')+'\n');
    p.on('close',code=>code===0&&bytes.startsWith('UklG')?resolve(bytes):reject(Error('Local voice unavailable')));
  })
}
