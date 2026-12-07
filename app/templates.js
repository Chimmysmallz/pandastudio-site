/* Beliyona Studio mobile: starter templates. Every template is a complete video people can edit. */
(function(){
const T = [
  {id:'menu', name:'Food menu', emoji:'🍲', blurb:'Prices that count up', project:{theme:'lagos', charStyle:'clay', look:{skin:'#7a4a30', outfit:'#008751', hairStyle:'wrap', accent:'#e84393', hair:'#1b1210'}, music:'groove', transition:'mix',
    scenes:[
      {type:'title', title:'Fresh from *our kitchen*', sub:"Mama T's Kitchen, Yaba", badge:'NEW MENU', pose:'wave', say:'Hello! Fresh food is ready today.'},
      {type:'list', title:"Today's *menu*", items:[{label:'Jollof rice & chicken', value:'3500', prefix:'₦'},{label:'Fried rice & turkey', value:'4000', prefix:'₦'},{label:'Small chops (10)', value:'2500', prefix:'₦'},{label:'Zobo (50cl)', value:'800', prefix:'₦'}], pose:'point', say:'Jollof, fried rice, small chops and cold zobo.'},
      {type:'cta', title:'Hungry? *Order now*', button:'Order now', handle:'@mamatkitchen', pose:'cheer', say:'Send us a message and we deliver fast.'}]}},
  {id:'sale', name:'Big sale', emoji:'🏷️', blurb:'Discount countdown', project:{theme:'comic', charStyle:'comic', look:{skin:'#9a6342', outfit:'#ff3b3b', hairStyle:'afro', hair:'#1b1210'}, music:'upbeat', transition:'mix',
    scenes:[
      {type:'title', title:'Big *December* sale', sub:'Shoes, bags and more', badge:'THIS WEEK ONLY', pose:'cheer', say:'Our biggest sale of the year starts now!'},
      {type:'stat', items:[{value:'50', suffix:'%', label:'off selected items'}], pose:'present', say:'Up to fifty percent off.'},
      {type:'list', title:'Best *deals*', items:[{label:'Sneakers', value:'15000', prefix:'₦'},{label:'Tote bags', value:'8500', prefix:'₦'},{label:'Sandals', value:'6000', prefix:'₦'}], pose:'point', say:'Sneakers, bags and sandals at crazy prices.'},
      {type:'cta', title:'Before it *sells out*', button:'Shop now', handle:'Link in bio', pose:'wave', say:'Shop now before it sells out.'}]}},
  {id:'lesson', name:'Class lesson', emoji:'📚', blurb:'Explain + quiz', project:{theme:'mint', charStyle:'doodle', look:{skin:'#e8b98f', outfit:'#7a4dff', hairStyle:'bun', hair:'#3b2416'}, music:'playful', transition:'mix',
    scenes:[
      {type:'title', title:'What is *one half*?', sub:'Maths in 30 seconds', pose:'wave', say:'Hi class! Today we learn about one half.'},
      {type:'list', title:'A half means…', items:[{label:'2 equal parts', value:''},{label:'Each part is 1/2', value:''},{label:'2 halves make 1 whole', value:''}], pose:'explain', say:'Cut something into two equal parts. Each part is one half.'},
      {type:'quiz', title:'Quick *quiz*!', options:['1/3','1/2','1/4'], answer:1, pose:'think', say:'Which one is one half?'},
      {type:'cta', title:'Well *done*!', button:'Practise at home', handle:'Mrs Ade, Primary 3', pose:'cheer', say:'Great job! Practise at home.'}]}},
  {id:'quiz', name:'Quiz night', emoji:'❓', blurb:'Countdown + reveal', project:{theme:'night', charStyle:'mascot', look:{mascot:'robot', outfit:'#3df5c8'}, music:'upbeat', transition:'mix',
    scenes:[
      {type:'title', title:'Can you *guess* it?', sub:'3 seconds per question', pose:'wave', say:'Let us test your brain!'},
      {type:'quiz', title:'Capital of Nigeria?', options:['Lagos','Abuja','Kano'], answer:1, pose:'think', say:'What is the capital of Nigeria?'},
      {type:'quiz', title:'Which is *not* a planet?', options:['Mars','Venus','Moon'], answer:2, pose:'think', say:'Which one is not a planet?'},
      {type:'cta', title:'How many did you *get*?', button:'Comment below', handle:'Follow for part 2', pose:'cheer', say:'Tell us your score in the comments.'}]}},
  {id:'event', name:'Event invite', emoji:'🎉', blurb:'Date, time, venue', project:{theme:'grape', charStyle:'clay', look:{skin:'#5c3a28', outfit:'#ffd166', hairStyle:'braids', hair:'#1b1210', accent:'#ff5a8a'}, music:'upbeat', transition:'mix',
    scenes:[
      {type:'title', title:"You're *invited*!", sub:"Tolu's 30th birthday party", badge:'SAVE THE DATE', pose:'cheer', say:"You're invited to my birthday party!"},
      {type:'list', title:'The *details*', items:[{label:'Date', value:'Sat, 20 Dec'},{label:'Time', value:'4pm'},{label:'Dress code', value:'All white'}], pose:'point', say:'Saturday the twentieth, four pm. Wear white.'},
      {type:'cta', title:'Tell us you are *coming*', button:'RSVP now', handle:'Reply on WhatsApp', pose:'wave', say:'Please RSVP so we can plan.'}]}},
  {id:'review', name:'Customer review', emoji:'⭐', blurb:'Stars + rating', project:{theme:'paper', charStyle:'comic', look:{skin:'#b97a4f', outfit:'#e4572e', hairStyle:'short', hair:'#1b1210'}, music:'chill', transition:'mix', font:'classic',
    scenes:[
      {type:'quote', title:'What customers *say*', quote:'My hair has never looked this good. Fast, neat and friendly service!', author:'Funke, Surulere', stars:5, pose:'present', say:'Here is what Funke said about us.'},
      {type:'stat', items:[{value:'4.9', label:'average rating from 200+ clients'}], pose:'cheer', say:'Our clients rate us four point nine.'},
      {type:'cta', title:'Book your *spot*', button:'Book now', handle:'@glowhairstudio', pose:'wave', say:'Book your spot today.'}]}},
  {id:'launch', name:'Product launch', emoji:'🚀', blurb:'Features + numbers', project:{theme:'ocean', charStyle:'clay', look:{skin:'#d39b6c', outfit:'#1d1d27', hairStyle:'short', hair:'#1b1210', accent:'#ffe14d'}, music:'corporate', transition:'mix', font:'clean',
    scenes:[
      {type:'title', title:'Meet *PayLite*', sub:'Send money in one tap', badge:'JUST LAUNCHED', pose:'wave', say:'Meet PayLite, the easiest way to send money.'},
      {type:'list', title:'Why people *love* it', items:[{label:'Instant transfers', value:''},{label:'No hidden fees', value:''},{label:'Works on any phone', value:''}], pose:'explain', say:'Instant, no hidden fees, and it works on any phone.'},
      {type:'stat', items:[{value:'10000', suffix:'+', label:'people signed up in week one'}], pose:'cheer', say:'Over ten thousand people joined in one week.'},
      {type:'cta', title:'Try it *free*', button:'Download now', handle:'paylite.example', pose:'point', say:'Download it free today.'}]}},
  {id:'tips', name:'Quick tips', emoji:'💡', blurb:'Numbered tips', project:{theme:'sunset', charStyle:'doodle', look:{skin:'#9a6342', outfit:'#00b3a4', hairStyle:'afro', hair:'#1b1210'}, music:'chill', transition:'mix',
    scenes:[
      {type:'title', title:'3 tips to *save money* in December', pose:'wave', say:'Three quick tips to save money this December.'},
      {type:'list', title:'Save *smarter*', items:[{label:'1. Set a gift budget', value:''},{label:'2. Cook at home more', value:''},{label:'3. Buy before the rush', value:''}], pose:'explain', say:'Set a budget, cook at home, and buy early.'},
      {type:'cta', title:'Want more *tips*?', button:'Follow us', handle:'@moneywithada', pose:'cheer', say:'Follow us for more money tips.'}]}},
];
window.BST = T;
})();
