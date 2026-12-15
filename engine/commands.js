// Shared by the server-side voice host and browser game. A sentence containing
// a command is conversation. A command with punctuation or emoji is still play.
const actions=new Set('fish me dash bite open surge grow feast net snip rescue shell dance cheer color rank help'.split(' '));
const aliases=new Map([['colour','color'],['commands','help'],['stats','rank']]);
const canonical=word=>aliases.get(word)||word;
export const colors=Object.freeze({pink:'#ff7bc0',purple:'#c19aff',blue:'#70acff',cyan:'#60faff',
  mint:'#64ffcb',green:'#adff63',gold:'#ffdc51',red:'#ff715e',orange:'#ff9d5b',rainbow:'rainbow',off:''});
function clean(raw) {
  return String(raw??'').normalize('NFKC').replace(/[\p{Cf}\uFE0F]/gu,'').trim().toLowerCase();
}
export function parseCommand(raw) {
  const phrase=clean(raw).replace(/^[\s!/#.\p{Extended_Pictographic}]+/u,'')
    .replace(/[\s!?.,…\p{Extended_Pictographic}\p{Emoji_Modifier}]+$/u,'');
  const words=phrase.split(/\s+/);
  const command=canonical(words[0]);
  if(!actions.has(command))return null;
  if(words.length===1)return {command,arg:''};
  if(command==='cheer' && words.length===2 && /^@[\p{L}\p{N}._-]{1,32}$/u.test(words[1]))
    return {command,arg:words[1].slice(1)};
  if(command==='color' && words.length===2 && Object.hasOwn(colors,words[1]))
    return {command,arg:words[1]};
  return null;
}

export function silentCommand(raw) {
  const line=clean(raw);
  if(!line)return false;
  if(parseCommand(line) || /^[!/]+\s*[\p{L}\p{N}_]/u.test(line))return true;
  // Mute command-only chants and lists without granting extra actions.
  const tokens=line.match(/[\p{L}\p{N}_]+/gu) || [];
  return tokens.length>0 && tokens.every(w=>actions.has(canonical(w)));
}
