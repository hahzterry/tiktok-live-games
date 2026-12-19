const words=new Set(['SEAL','OPEN','CLOSED','FORMSTORM','FILE','APPEAL','GOLDKEY','HELP','YES','NO','DUCK','CAT','ENCORE','WAVE','MYSTERY','1','2','3','FACT','KEEP','SCRAP','BAKE','STIR','BERRY','CHOCO','CUPS','RED','BLUE','GREEN']);
export function command(text){
  const str=String(text||'').normalize('NFKC').replace(/[\p{Cf}\uFE0F]/gu,'').trim();
  if(/^🦆{1,3}$/u.test(str))return 'DUCK';
  if(/^[🐱🐈😺]{1,3}$/u.test(str))return 'CAT';
  const word=str.replace(/^[\s!#/\p{Extended_Pictographic}]+|[\s?.,!\p{Extended_Pictographic}]+$/gu,'').toUpperCase();
  if(words.has(word))return word;
  return /^[!/]/.test(str)||word.split(/\s+/).every(w=>words.has(w))?'MUTE':'';
}
export const silentCommand=text=>!!command(text);
