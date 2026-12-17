// Collection names: Telegram Gifts Wiki, 2026-12-15. Catalog is independent
// of Telegram; its serials, prices and supply limits are local CW-Gram values.
// Public Fragment thumbnails are optional reference previews, not token ownership.
const series = `
newhoarsehorse|New Hoarse Horse|candy
mythmask|Myth Mask|alien
resistancedog|Resistance Dog|dog_face
luckylocket|Lucky Locket|heart_with_ribbon
miragelamp|Mirage Lamp|magic_wand
algorithmcup|Algorithm Cup|trophy
intelligencecup|Intelligence Cup|trophy
finepen|Fine Pen|magic_wand
durovsglasses|Durov's Glasses|gem_stone
libertyfigure|Liberty Figure|trophy
surgeboard|Surge Board|rocket
vicecream|Vice Cream|ice_cream
chillflame|Chill Flame|fire
timelessbook|Timeless Book|star
moodpack|Mood Pack|wrapped_gift
poolfloat|Pool Float|balloon
rarebird|Rare Bird|butterfly
victorymedal|Victory Medal|trophy
ufcstrike|UFC Strike|trophy
khabibspapakha|Khabib's Papakha|top_hat
blingbinky|Bling Binky|gem_stone
moneypot|Money Pot|gem_stone
prettyposy|Pretty Posy|bouquet
faithamulet|Faith Amulet|gem_stone
happybrownie|Happy Brownie|cookie
icecream|Ice Cream|ice_cream
instantramen|Instant Ramen|hot_beverage
moussecake|Mousse Cake|shortcake
springbasket|Spring Basket|bouquet
cloverpin|Clover Pin|four_leaf_clover
freshsocks|Fresh Socks|snowflake
skystiletto|Sky Stiletto|gem_stone
artisanbrick|Artisan Brick|gem_stone
mightyarm|Mighty Arm|trophy
inputkey|Input Key|gem_stone
ionicdryer|Ionic Dryer|sparkles
jollychimp|Jolly Chimp|teddy_bear
moonpendant|Moon Pendant|crescent_moon
stellarrocket|Stellar Rocket|rocket
lowrider|Low Rider|rocket
snoopcigar|Snoop Cigar|fire
snoopdogg|Snoop Dogg|dog_face
swagbag|Swag Bag|wrapped_gift
westsidesign|Westside Sign|star
cupidcharm|Cupid Charm|red_heart
joyfulbundle|Joyful Bundle|wrapped_gift
valentinebox|Valentine Box|heart_with_ribbon
whipcupcake|Whip Cupcake|shortcake
lushbouquet|Lush Bouquet|bouquet
heartlocket|Heart Locket|heart_with_ribbon
bowtie|Bow Tie|heart_with_ribbon
heroichelmet|Heroic Helmet|crown
nailbracelet|Nail Bracelet|ring
restlessjar|Restless Jar|crystal_ball
lightsword|Light Sword|sparkles
gemsignet|Gem Signet|ring
snakebox|Snake Box|wrapped_gift
xmasstocking|Xmas Stocking|christmas_tree
petsnake|Pet Snake|four_leaf_clover
bigyear|Big Year|sparkles
bondedring|Bonded Ring|ring
holidaydrink|Holiday Drink|hot_beverage
easteregg|Easter Egg|rainbow
jackinthebox|Jack-in-the-Box|wrapped_gift
witchhat|Witch Hat|top_hat
nekohelmet|Neko Helmet|cat_face
tamagadget|Tama Gadget|alien
winterwreath|Winter Wreath|christmas_tree
candycane|Candy Cane|candy
electricskull|Electric Skull|alien
snowglobe|Snow Globe|snowman
recordplayer|Record Player|star
sakuraflower|Sakura Flower|cherry_blossom
tophat|Top Hat|top_hat
sleighbell|Sleigh Bell|christmas_tree
diamondring|Diamond Ring|ring
lootbag|Loot Bag|wrapped_gift
lovepotion|Love Potion|heart_with_ribbon
gingercookie|Ginger Cookie|cookie
lolpop|Lol Pop|lollipop
minioscar|Mini Oscar|trophy
starnotepad|Star Notepad|star
iongem|Ion Gem|gem_stone
eternalcandle|Eternal Candle|fire
crystalball|Crystal Ball|crystal_ball
flyingbroom|Flying Broom|crescent_moon
swisswatch|Swiss Watch|watch
bdaycandle|B-Day Candle|birthday_cake
bunnymuffin|Bunny Muffin|shortcake
hypnolollipop|Hypno Lollipop|lollipop
astralshard|Astral Shard|gem_stone
madpumpkin|Mad Pumpkin|jack-o-lantern
voodoodoll|Voodoo Doll|teddy_bear
deskcalendar|Desk Calendar|star
jinglebells|Jingle Bells|christmas_tree
cookieheart|Cookie Heart|cookie
hangingstar|Hanging Star|star
snowmitten|Snow Mitten|snowflake
lovecandle|Love Candle|red_heart
jesterhat|Jester Hat|top_hat
lunarsnake|Lunar Snake|crescent_moon
partysparkler|Party Sparkler|sparkles
genielamp|Genie Lamp|magic_wand
homemadecake|Homemade Cake|birthday_cake
santahat|Santa Hat|top_hat
vintagecigar|Vintage Cigar|fire
eternalrose|Eternal Rose|rose
perfumebottle|Perfume Bottle|bottle_with_popping_cork
sharptongue|Sharp Tongue|fire
trappedheart|Trapped Heart|red_heart
toybear|Toy Bear|teddy_bear
plushpepe|Plush Pepe|frog
preciouspeach|Precious Peach|cherry_blossom
signetring|Signet Ring|ring
jellybunny|Jelly Bunny|rabbit_face
durovscap|Durov's Cap|top_hat
spicedwine|Spiced Wine|hot_beverage
berrybox|Berry Box|bouquet
kissedfrog|Kissed Frog|frog
magicpotion|Magic Potion|magic_wand
skullflower|Skull Flower|rose
evileye|Evil Eye|crystal_ball
scaredcat|Scared Cat|cat_face
hexpot|Hex Pot|crystal_ball
spyagaric|Spy Agaric|four_leaf_clover
`.trim().split('\n').map(l=>l.split('|'));
const limited = `
telegrampin|Telegram Pin|star|500
grave|Grave|rose|15000
coffin|Coffin|wrapped_gift|5000
durovstatuette|Durov's Statuette|trophy|41000
tshirt|T-shirt|wrapped_gift|10000
durovsneakers|Durov's Sneakers|sparkles|10000
case|Case|wrapped_gift|5000
sandcastle|Sand Castle|crown|500
coconutdrink|Coconut Drink|hot_beverage|150
creamicecream|Cream Ice Cream|ice_cream|150
redstar|Red Star|star|100
birdmark|Bird Mark|butterfly|150
mayday|1 May|bouquet|100
eastercake|Easter Cake|birthday_cake|75
eightroses|Eight Roses|rose|200
`.trim().split('\n').map(l=>l.split('|'));
const palettes=[['#325e75','#142e45'],['#7c425e','#3b2338'],['#337459','#173d30'],['#6a539b','#30254d'],['#a57643','#52351e'],['#536978','#273741']];
function expandCatalog(old,regular){
 const bySlug=new Map(old.map(g=>[g.slug,g]));
 const nft=series.map(([slug,name,art],i)=>{const prev=bySlug.get(slug);return {...(prev||{slug,name,stars:150+(i%8)*50,bg:palettes[i%palettes.length],sampleId:1,limit:15000}),art,preview:true};});
 const non=limited.map(([id,name,art,stars],i)=>({id,name,art,stars:Number(stars),bg:palettes[i%palettes.length]}));
 return {nft,regular:[...regular,...non]};
}
module.exports={expandCatalog,series,limited};
