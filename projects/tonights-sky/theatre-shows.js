/* Shows bundled with the VR Planetarium Theatre, and the "More shows" board.
   The .ssc files are plain-text Stellarium scripts. They are read by our own
   small interpreter (theatre-ssc.js); they are never run with eval. */
window.THEATRE_SHOWS = [
  { id: 'time_machine', file: 'time_machine.ssc', title: 'The Sky Time Machine', byline: 'Everyday Cool',
    author: 'Everyday Cool (Steven Powell, with AI assistance)', license: 'MIT / CC BY 4.0',
    description: '4,500 years of precession in two minutes: Thuban, Polaris, Errai.',
    credit: 'Original show for this theatre.' },
  { id: 'binocular_highlights', file: 'binocular_highlights.ssc', title: 'Binocular Highlights', byline: 'Alexander Wolf',
    author: 'Alexander Wolf (data from Gary Seronik\'s book "Binocular Highlights")', license: 'Public Domain',
    description: 'A season-by-season hop around clusters, doubles and nebulae you can see with binoculars.',
    credit: 'Stellarium script by Alexander Wolf, Public Domain. From the Stellarium project scripts folder.' },
  { id: 'planets_tour', file: 'planets_tour.ssc', title: 'Planet Objects Tour', byline: 'C. Gaudion, Alchymylab',
    author: 'C. Gaudion, Alchymylab', license: 'Public Domain',
    description: 'Visits each planet in turn. Moons are not drawn here, so those stops are skipped.',
    credit: 'Stellarium script by C. Gaudion (Alchymylab), Public Domain. From the Stellarium project scripts folder.' },
  { id: 'zodiac', file: 'zodiac.ssc', title: 'Zodiac', byline: 'Matthew Gates',
    author: 'Matthew Gates', license: 'Public Domain',
    description: 'Walks around the ecliptic through the constellations of the zodiac.',
    credit: 'Stellarium script by Matthew Gates, Public Domain. From the Stellarium project scripts folder.' },
  { id: 'constellations_tour', file: 'constellations_tour.ssc', title: 'Constellations Tour', byline: 'Alexander Wolf',
    author: 'Alexander Wolf', license: 'Public Domain',
    description: 'A long tour of all 88 constellations (about 20 minutes).',
    credit: 'Stellarium script by Alexander Wolf, Public Domain. From the Stellarium project scripts folder.' }
];

/* Links checked 4 December 2026. External sites have their own terms. */
window.THEATRE_MORE = [
  { name: 'Stellarium scripts folder', what: 'The free .ssc shows that ship with Stellarium. Most are Public Domain.', short: 'github.com/Stellarium/stellarium → scripts',
    url: 'https://github.com/Stellarium/stellarium/tree/master/scripts' },
  { name: 'Stellarium scripting guide', what: 'How .ssc scripts work, if you want to write your own show.', short: 'stellarium.org/doc/head/scripting.html',
    url: 'https://stellarium.org/doc/head/scripting.html' },
  { name: 'ESO fulldome videos', what: 'Free fulldome planetarium clips and shows from the European Southern Observatory.', short: 'eso.org → videos → fulldome',
    url: 'https://www.eso.org/public/videos/archive/category/fulldome/' },
  { name: 'ESA/Hubble fulldome videos', what: 'Fulldome clips made from Hubble data.', short: 'esahubble.org → videos → fulldome',
    url: 'https://esahubble.org/videos/archive/category/fulldome/' },
  { name: 'NOIRLab fulldome videos', what: 'Fulldome clips from US national observatories.', short: 'noirlab.edu → videos → fulldome',
    url: 'https://noirlab.edu/public/videos/archive/category/fulldome/' },
  { name: 'Fulldome Database (FDDB)', what: 'A big catalogue of planetarium shows; many are paid, some are free.', short: 'fddb.org',
    url: 'https://fddb.org/' }
];
