// Four-letter ASCII words keep every invitation at exactly 15 characters.
export const invitationWords = Object.freeze(`
able aced aces acre acts adds afar aged ages aide aims airs airy ally aloe also
alto alum amen amid anew ants apes apex apps aqua arch arcs area aria arid arms
army arts asks atom aunt aura auto avid away awed awry axes axis axle baby back
bags bail bait bake bale ball balm band bank barb bard bark barn base bass bath
bats bays bead beak beam bean bear beat beau beck beef bees beet bell belt bend
bent best beta bets bide bids bike bill bind bins bird bite bits blob blog blot
blue blur boar boat boil bold bolt bond bone book boom boon boot born boss both
bout bowl bows boxy boys brag bran bred brew brie brim brow buck buds buff bugs
bulb bulk bull bump bunk buns buoy burl burn burr bush busy buys buzz byte cafe
cage cake calf call calm came camp cane cape caps card care carp cars cart case
cash cast cats cave cell cent chat chef chew chic chin chip chop chow cine cite
city clad clam clan clap clay clip clog club clue coal coat cobs code coin cola
cold colt comb come cone cook cool coop cope copy cord core cork corn cost cove
cozy crab cram crew crop crow cube cups curb cure curl cusp cute cuts cyan dads
dais dale dame damp dare dark dart dash data date dawn days deal dean dear deck
deed deep deer deli dell demo dent desk dial dice diet dill dime dine dips disc
dish disk dive dock docs does dogs doll dome done door dose dots dove down drag
draw dray drew drip drop drum dual duck duel duet duke dune dusk dust duty dyed
each earl earn ears east easy eats echo edge edit eels eggs else emir emit ends
epic euro even ever exam exit eyes face fact fade fair fall fame fang fans fare
farm fast fate fawn faze fear feat feed feel fees feet fell felt fend fern fest
figs file fill film find fine fins fire firm fish fits five flag flap flat flaw
fled flew flex flip flow flux foam fold folk fond font food foot ford fork form
fort four free frog from fuel full fund furl fuse fuzz gain gala gale game gaps
gasp gate gave gaze gear gems gene germ gets gift girl give glad glen glow glue
glum goal goat goes gold golf gone gong good goof gown grab gray grew grid grin
grip grit grow gulf gust guys gyms hail hair half hall halt hand hang hard hare
harp hats have hawk haze head heal hear heat heel held help hens herb herd here
hero hers hide high hike hill hint hits hold holy home hood hook hoop hope hops
horn hose host hour huge hugs hull hunt huts hymn hype icon idea idle inch info
into ions iris iron isle itch item jade jams jars jaws jazz jean jeep jets jobs
join joke jolt july jump june jury just keel keen keep kelp kept keys kick kids
kiln kilo kind king kite kits kiwi knee knew knit knot know lace lack lady lake
lamb lamp land lane lark last late lava lawn lead leaf lean leap left legs lend
lens less life lift like lily lime line link lion list live load loaf loan lock
loft logo logs long look loop lore loud love luck lure lush lute lynx mace made
mail main make mall many maps mark mask mass mast mate math mayo maze meal meat
meek meet melt menu mere mesh mice mild mile milk mill mind mine mini mint mist
mode mole mood moon more moss most moth move much mule muse must mute myth nail
name navy near neat neck need neon nest nets news newt next nice nine node none
noon norm nose note noun nova oaks oats odds oils okay once ones only opal open
ours oval oven over owls owns pace pack pads page paid pair palm pans park part
pass past path paws peak pear peas peel peer pens pets pick pies pile pine pink
pipe plan play plum plus poem poet pole pond pony pool port post pour pout prep
puff pull pump pups pure push puts quad quit quiz race rack raft rail rain ramp
rang rank rare rate rays read real reed reef reel rely rent rest rice rich ride
ring rink ripe rise road robe rock rode role roll roof room root rope rose rows
ruby rule runs rush safe sage said sail sale salt same sand sang save scan seal
seas seat seed seek seem seen self sell send sent shed ship shoe shop show shut
side sigh sign silk sing sink site size slip slow snap snow soap soft soil sold
some song soon sort soul soup spin spot star stay stem step stop such suit sure
surf swan swim tabs taco tags tail take tale talk tall tank tape task taxi teal
team tear tech tell tent test text than that thaw them then they thin this tide
tidy tied ties tile time tiny toad told toll tone took tool toss tour town toys
trap tree trim trip true tuna turn twin type undo unit upon urge used user uses
vary vase vast veil vent very vest view vine visa void volt vote wait wake walk
wall want warm wash wave waxy ways wear week well went were west what when wide
wild will wind wine wing wire wish with wolf wood wool word work worn wrap wren
yard yarn yawn year yell yoga york your zero zest zinc zone zoom
`.trim().split(/\s+/));

function randomIndex(size) {
  const sample = new Uint32Array(1);
  // Discard the partial range so every word and digit group is equally likely.
  const limit = 2 ** 32 - (2 ** 32 % size);
  do {
    crypto.getRandomValues(sample);
  } while (sample[0] >= limit);
  return sample[0] % size;
}

export function generateTemporaryPassword() {
  const words = Array.from({length: 3}, () => {
    const word = invitationWords[randomIndex(invitationWords.length)];
    return word[0].toUpperCase() + word.slice(1);
  });
  return words.join('') + String(randomIndex(1000)).padStart(3, '0');
}
