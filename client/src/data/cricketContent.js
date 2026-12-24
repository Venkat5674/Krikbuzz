export const IMAGES = {
  stadium: '/images/cricket_hero_stadium_1798088894027.jpg',
  batterAction: '/images/cricket_batter_drive_1798088895364.jpg',
  bowlerAction: '/images/cricket_bowler_yorker_1798088896082.jpg',
  tacticsBall: '/images/cricket_blog_tactics_1798088895271.jpg',
  playerBatter: '/images/cricket_player_batter_1798088897721.jpg',
  playerBowler: '/images/cricket_player_bowler_1798088895055.jpg',
};

export const HERO_SLIDES = [
  {
    id: 'live-ind-aus',
    kicker: 'Live Match Centre · Ball-by-Ball Stream',
    title: 'IND vs AUS: Floodlight T5 Showdown Live Now',
    summary:
      'Watch every delivery land in real time with instant scorecard math, AI commentary, over predictions, and moderated fan chat.',
    image: IMAGES.stadium,
    teams: ['IND', 'AUS'],
    ctaLabel: 'Watch Live Feed',
    targetSection: 'match-centre',
  },
  {
    id: 'ind-sl-t20',
    kicker: 'Sri Lanka tour of India · Dec 2026',
    title: 'Powerplay Blueprint Ahead of the Cuttack T20I',
    summary:
      'India face Sri Lanka in the 2nd T20I on Dec 24 at Barabati Stadium before moving to Pune on Dec 27 for the series decider.',
    image: IMAGES.batterAction,
    teams: ['IND', 'SL'],
    ctaLabel: 'Read Tactical Preview',
    articleId: 'ind-sl-cuttack-preview',
  },
  {
    id: 'sa-eng-test',
    kicker: 'ICC World Test Championship · Dec 26–30',
    title: 'Seam & Bounce: England vs South Africa Boxing Day Test',
    summary:
      'High-pace spells and steep bounce define the marquee 2nd Test as England tour South Africa in the festive WTC window.',
    image: IMAGES.bowlerAction,
    teams: ['SA', 'ENG'],
    ctaLabel: 'Explore Match Report',
    articleId: 'sa-eng-boxing-day',
  },
  {
    id: 'aus-nz-mcg',
    kicker: 'New Zealand tour of Australia · MCG Test',
    title: 'Trans-Tasman Rivalry Arrives at the MCG (Dec 25–29)',
    summary:
      'The 3rd Test at the Melbourne Cricket Ground brings disciplined red-ball craft and WTC points into sharp focus.',
    image: IMAGES.tacticsBall,
    teams: ['AUS', 'NZ'],
    ctaLabel: 'Read Series Guide',
    articleId: 'aus-nz-mcg-guide',
  },
];

// Current international cricket schedule around December 2026.
export const INTERNATIONAL_FIXTURES = [
  {
    id: 'demo',
    isLiveStream: true,
    format: 'T5 Live',
    series: 'Krikbuzz Live Demo Stream',
    teamA: 'IND',
    teamB: 'AUS',
    teamAName: 'India',
    teamBName: 'Australia',
    statusLabel: 'Live Now',
    venue: 'Live Broadcast Arena',
    dateLabel: 'Ball-by-ball WS',
  },
  {
    id: 'ind-sl-2t20',
    isLiveStream: false,
    format: '2nd T20I',
    series: 'Sri Lanka tour of India',
    teamA: 'IND',
    teamB: 'SL',
    teamAName: 'India',
    teamBName: 'Sri Lanka',
    statusLabel: 'Upcoming',
    venue: 'Barabati Stadium, Cuttack',
    dateLabel: 'Dec 24, 2026',
  },
  {
    id: 'aus-nz-3test',
    isLiveStream: false,
    format: '3rd Test',
    series: 'New Zealand tour of Australia · WTC',
    teamA: 'AUS',
    teamB: 'NZ',
    teamAName: 'Australia',
    teamBName: 'New Zealand',
    statusLabel: 'Upcoming',
    venue: 'Melbourne Cricket Ground',
    dateLabel: 'Dec 25–29, 2026',
  },
  {
    id: 'sa-eng-2test',
    isLiveStream: false,
    format: '2nd Test',
    series: 'England tour of South Africa · WTC',
    teamA: 'SA',
    teamB: 'ENG',
    teamAName: 'South Africa',
    teamBName: 'England',
    statusLabel: 'Upcoming',
    venue: 'Boxing Day Test',
    dateLabel: 'Dec 26–30, 2026',
  },
  {
    id: 'ind-sl-3t20',
    isLiveStream: false,
    format: '3rd T20I',
    series: 'Sri Lanka tour of India',
    teamA: 'IND',
    teamB: 'SL',
    teamAName: 'India',
    teamBName: 'Sri Lanka',
    statusLabel: 'Scheduled',
    venue: 'MCA Stadium, Pune',
    dateLabel: 'Dec 27, 2026',
  },
];

export const FEATURED_PLAYERS = [
  {
    name: 'R. Sharma',
    fullName: 'Rohit Sharma',
    country: 'IND',
    role: 'Opening Batter',
    style: 'Right-hand bat',
    image: IMAGES.playerBatter,
    accent: 'from-blue-50 to-white dark:from-blue-950/35 dark:to-[#0A0A0A]',
  },
  {
    name: 'V. Kohli',
    fullName: 'Virat Kohli',
    country: 'IND',
    role: 'Top-Order Batter',
    style: 'Right-hand bat',
    image: IMAGES.batterAction,
    accent: 'from-blue-50 to-white dark:from-blue-950/30 dark:to-[#0A0A0A]',
  },
  {
    name: 'M. Starc',
    fullName: 'Mitchell Starc',
    country: 'AUS',
    role: 'Left-Arm Fast',
    style: 'Left-arm pace',
    image: IMAGES.playerBowler,
    accent: 'from-emerald-50 to-white dark:from-emerald-950/35 dark:to-[#0A0A0A]',
  },
  {
    name: 'P. Cummins',
    fullName: 'Pat Cummins',
    country: 'AUS',
    role: 'Fast Bowler',
    style: 'Right-arm pace',
    image: IMAGES.bowlerAction,
    accent: 'from-amber-50 to-white dark:from-amber-950/30 dark:to-[#0A0A0A]',
  },
  {
    name: 'T. Head',
    fullName: 'Travis Head',
    country: 'AUS',
    role: 'Opening Batter',
    style: 'Left-hand bat',
    image: null,
    initials: 'TH',
    accent: 'from-emerald-50 to-white dark:from-emerald-950/35 dark:to-[#0A0A0A]',
  },
  {
    name: 'J. Bumrah',
    fullName: 'Jasprit Bumrah',
    country: 'IND',
    role: 'Strike Bowler',
    style: 'Right-arm pace',
    image: null,
    initials: 'JB',
    accent: 'from-blue-50 to-white dark:from-blue-950/35 dark:to-[#0A0A0A]',
  },
];

export function getPlayerVisual(playerName, fallbackCountry = 'IND') {
  const match = FEATURED_PLAYERS.find((p) => p.name === playerName);
  if (match) return match;
  const parts = String(playerName || 'P').replace(/[^a-zA-Z\s]/g, '').trim().split(/\s+/);
  const initials = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : parts[0].slice(0, 2).toUpperCase();
  return {
    name: playerName || 'Player',
    fullName: playerName || 'Player',
    country: fallbackCountry,
    role: fallbackCountry === 'IND' ? 'India Squad' : 'Australia Squad',
    style: 'International',
    image: fallbackCountry === 'IND' ? IMAGES.playerBatter : IMAGES.playerBowler,
    initials,
    accent:
      fallbackCountry === 'IND'
        ? 'from-blue-50 to-white dark:from-blue-950/35 dark:to-[#0A0A0A]'
        : 'from-emerald-50 to-white dark:from-emerald-950/35 dark:to-[#0A0A0A]',
  };
}

export const BLOG_ARTICLES = [
  {
    id: 'ind-sl-cuttack-preview',
    category: 'T20I Preview',
    date: 'Dec 23, 2026',
    readTime: '4 min read',
    author: 'Krikbuzz Editorial',
    teams: ['IND', 'SL'],
    image: IMAGES.batterAction,
    title: 'Barabati Lights: Key Matchups for the 2nd T20I Between India and Sri Lanka',
    excerpt:
      'Dew, shorter square boundaries, and attacking powerplay spin shape the tactical script as the series moves to Cuttack on December 24.',
    body: [
      'As India and Sri Lanka head to Barabati Stadium in Cuttack on December 24, winning the middle-phase matchups could tilt the white-ball contest early. Evening humidity in coastal Odisha historically brings dew into play during the second innings, rewarding teams that take calculated risks with the new ball.',
      'India will look to maintain positive scoring pressure across overs 1–6 before deploying hard-length pace and leg-spin through the middle. Sri Lanka’s strongest counter rests on early wicket-taking bursts and keeping the required run rate manageable ahead of the death overs.',
      'Following Cuttack, the tour shifts west to the Maharashtra Cricket Association Stadium in Pune on December 27 for the 3rd T20I, giving both squads a rapid test across contrasting pitch speeds and boundary dimensions.',
    ],
  },
  {
    id: 'aus-nz-mcg-guide',
    category: 'WTC Analysis',
    date: 'Dec 23, 2026',
    readTime: '5 min read',
    author: 'Match Desk',
    teams: ['AUS', 'NZ'],
    image: IMAGES.tacticsBall,
    title: 'Discipline at the G: Why First-Session Patience Will Decide the 3rd Test',
    excerpt:
      'Australia and New Zealand bring crisp seam attack depth to the Melbourne Cricket Ground for the December 25–29 World Test Championship clash.',
    body: [
      'The trans-Tasman rivalry arrives at the Melbourne Cricket Ground with vital ICC World Test Championship points on the line. Early morning moisture under cover leaves a distinct green tinge across the pitch, rewarding disciplined fourth-stump lines during the opening two sessions.',
      'Historically, batters who weather the first 25 overs at the MCG unlock much flatter scoring windows on days two and three. Rotating strike against disciplined length bowling prevents momentum from stalling when the ball loses its initial hardness.',
      'Expect captains to carefully balance workload across four frontline pace options while preparing spin containment once footmarks sharpen late in the Test.',
    ],
  },
  {
    id: 'sa-eng-boxing-day',
    category: 'Feature Story',
    date: 'Dec 22, 2026',
    readTime: '6 min read',
    author: 'Test Cricket Desk',
    teams: ['SA', 'ENG'],
    image: IMAGES.bowlerAction,
    title: 'Bounce, Pace & Nerve: Inside the England vs South Africa Boxing Day Test',
    excerpt:
      'Aggressive batting tempo meets relentless South African seam bowling as the 2nd Test begins on December 26.',
    body: [
      'Few calendars in world sport match the intensity of a Boxing Day Test in South Africa. When England square off against the Proteas from December 26 to 30, contrasting tactical philosophies take center stage under crisp summer skies.',
      'South Africa’s attack thrives on extracting extra bounce from a good length, challenging batters to play decisively off the back foot. England’s answer typically leans on proactive crease movement and rapid run scoring to disrupt bowler rhythm.',
      'With WTC standings tightly grouped heading into the new year, every session—especially the final hour after tea—carries outsized weight.',
    ],
  },
  {
    id: 'ai-live-cricket-guide',
    category: 'Match Centre',
    date: 'Dec 22, 2026',
    readTime: '3 min read',
    author: 'Krikbuzz Tech',
    teams: ['IND', 'AUS'],
    image: IMAGES.stadium,
    title: 'How Deterministic Ball Sequencing Keeps Real-Time Scorecards Gap-Free',
    excerpt:
      'Behind every live over prediction, run-rate figure, and grounded AI answer is an ordered sequence log designed for zero missed deliveries.',
    body: [
      'Live sports feeds frequently drop connections when fans switch networks or enter crowded stadiums. By stamping every delivery with a strictly increasing sequence number per match, Krikbuzz Live replays any missed deliveries in exact chronological order upon reconnect.',
      'Scorecards compute legal overs only—wides and no-balls never advance the legal ball counter—ensuring run rates stay mathematically exact down to the second decimal.',
      'When fans ask questions via text or voice in Ask the Match, answers are grounded strictly in the live aggregated stats snapshot so no score or player stat is ever fabricated.',
    ],
  },
];
