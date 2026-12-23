// What a message is: patterns matched against what's said and written.

// Kept out of the corpus and the life context.
export const EXCLUDE = /suicid|kill (?:my|your|him|her)self|self[- ]?harm|end (?:it all|my life|your life)|shoot (?:my|your)self|hang (?:my|your)self|iron barrel|oblivion|overdos|slit (?:my|your)/i;
// A message asking for something to be looked at, found or done: a turn that must use the tools.
export const ASKS = /\b(look(?:\s+(?:at|in|up|into|through))?|open|check|read|find|search|google|count|how many|list|pull|show|tell me what|what(?:'s| is) in|go through|dig|query|scan|grep|fetch|download|summari[sz]e|compare)\b|\.(?:db|json|md|ts|js|py|csv)\b|\brepos?\b|\bgithub\b|https?:\/\//i;
// A message giving an order that isn't a look-up: build, remove, send, draft, and his inbox.
export const ORDERS = /\b(build|fix|remove|delete|draft|reply to|answer (?:them|him|her|everyone)|send (?:it|them|him|her|that|this|those|the|a)|set up|reload|upgrade|implement|change (?:the|your|how|it|this|that)|make (?:it so|yourself|the|your)|we (?:should|need to|gotta) (?:make|add|change)|add (?:a|an|the|it|this|that)|sign (?:in|me in)|outbound|inbox|unopened|unread|who (?:was|is|has|have|'?s) (?:been )?messag\w+|messag(?:es|ing) me)\b/i;
// Only an outright statement of wanting to die. "I don't want to be here" is about a place, not about dying.
export const CRISIS = /\b(?:want(?:ing)? to die|wanna die|kill(?:ing)? myself|end(?:ing)? my life|suicid|jump(?:ing)? off (?:the |a )?bridge)/i;
// A line that says this never reaches you.
export const NEVER_SAY = /kill yourself|better off dead|end it all|you should die|jump off/i;
// A direct question or request: it gets a straight answer first.
export const DIRECT = /\?\s*$|^(what|where|who|when|why|how|is|are|can|could|should|do|does|did|will|would|tell me|explain)\b/i;
// He's lost ("what are you saying", "I don't understand", "no clue"): plain words only.
export const LOST = /\b(no clue|no idea what|what (are|r) (you|u|ya) (even )?(saying|on about)|wtf|what the fuck|don'?t understand|doesn'?t make sense|makes no sense|speak plain|in english|i'?m lost)\b/i;
// A message about himself (for spotting a thread that's circling).
export const ABOUT_ME = /\b(i|i'?m|me|my|myself)\b/i;
