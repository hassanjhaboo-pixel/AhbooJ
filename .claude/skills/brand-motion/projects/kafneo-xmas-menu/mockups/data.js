// Same copy and prices as menu.html, shared by the three mockups.
const MENU={
 title:'Christmas at Kafneo', intro:'Six drinks for the season.',
 extras:[['Alternative milk','5'],['Any Christmas syrup, in any drink','6']], note:'Prices in TTD',
 drinks:[
  {name:'Coquito Latte',hot:'hot_coquito',iced:'coquito-latte',p:{s:37,l:47,i:57},
   desc:'Our coquito meets espresso: coconut, cinnamon and nutmeg with sweet warm spice, a creamy body, and the coffee still coming through.'},
  {name:'Brown Sugar Bay Leaf Latte',hot:'hot_bayleaf',iced:'iced_bayleaf',p:{s:37,l:47,i:57},
   desc:'Espresso with brown sugar and bay leaf. Cozy and familiar, a little unexpected, and easier to love than you\'d think.'},
  {name:'Cinnamon Dulce Latte',hot:'hot_dulce',iced:'iced_dulce',p:{s:37,l:47,i:57},
   desc:'Espresso swirled with cinnamon dulce de leche syrup, topped with whipped cream and a dusting of cinnamon. Rich, warm and made for a sweet tooth.'},
  {name:'Peppermint Mocha',hot:'hot_peppermint',iced:'iced_peppermint',p:{s:37,l:47,i:57},
   desc:'The Christmas classic. Espresso, rich chocolate and cool peppermint under whipped cream and crushed candy cane. Chocolatey and comforting.'},
  {name:'Sorrel Spritzer',iced:'iced_sorrel',p:{i:35},
   desc:'The taste of Christmas in a glass. Our sorrel, sweet and spiced, topped with sparkling water over ice. Bubbly, comforting and coffee free.'},
  {name:'Sorrel Matcha',iced:'iced_sorrelmatcha',p:{i:52},
   desc:'Ruby sorrel under matcha green. Christmas, colour-coded.'}
 ]};
const A='../../../brand/assets/kafneo/', D=A+'drinks/';
const $=id=>document.getElementById(id);
function ready(){window.ready=Promise.all([document.fonts.ready,...[...document.images].map(im=>im.complete?1:new Promise(r=>{im.onload=im.onerror=r}))])}
