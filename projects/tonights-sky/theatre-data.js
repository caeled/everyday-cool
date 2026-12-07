/* Planetarium Theatre (theatre.html): places, time trips, spotlight pictures and sky surveys.
 * Original Everyday Cool writing (CC BY 4.0) and data tables (MIT). Every picture's credit and licence
 * is listed here and in THIRD-PARTY.md; the console shows the credit whenever a picture is on the dome. */
(function (root) {
  'use strict';

  /* World cities for the place picker, grouped so the console can show one region at a time.
     Times are shown in each place's own time zone. No home towns: the default is Columbus, Ohio. */
  var REGIONS = [
    { id: 'na', name: 'NORTH AMERICA', places: [
      ['columbus', 'Columbus, Ohio', 39.96, -83.00, 'America/New_York'],
      ['newyork', 'New York City', 40.71, -74.01, 'America/New_York'],
      ['miami', 'Miami, Florida', 25.76, -80.19, 'America/New_York'],
      ['houston', 'Houston, Texas', 29.76, -95.37, 'America/Chicago'],
      ['denver', 'Denver, Colorado', 39.74, -104.99, 'America/Denver'],
      ['flagstaff', 'Flagstaff, Arizona', 35.20, -111.65, 'America/Phoenix'],
      ['losangeles', 'Los Angeles', 34.05, -118.24, 'America/Los_Angeles'],
      ['vancouver', 'Vancouver, Canada', 49.28, -123.12, 'America/Vancouver'],
      ['toronto', 'Toronto, Canada', 43.65, -79.38, 'America/Toronto'],
      ['mexicocity', 'Mexico City', 19.43, -99.13, 'America/Mexico_City'],
      ['anchorage', 'Anchorage, Alaska', 61.22, -149.90, 'America/Anchorage'],
      ['maunakea', 'Mauna Kea, Hawaii', 19.82, -155.47, 'Pacific/Honolulu']
    ] },
    { id: 'sa', name: 'SOUTH AMERICA', places: [
      ['quito', 'Quito, Ecuador (equator)', -0.18, -78.47, 'America/Guayaquil'],
      ['bogota', 'Bogotá, Colombia', 4.71, -74.07, 'America/Bogota'],
      ['lima', 'Lima, Peru', -12.05, -77.04, 'America/Lima'],
      ['atacama', 'Atacama Desert, Chile', -23.02, -67.75, 'America/Santiago'],
      ['santiago', 'Santiago, Chile', -33.45, -70.67, 'America/Santiago'],
      ['buenosaires', 'Buenos Aires', -34.60, -58.38, 'America/Argentina/Buenos_Aires'],
      ['saopaulo', 'São Paulo, Brazil', -23.55, -46.63, 'America/Sao_Paulo'],
      ['rio', 'Rio de Janeiro', -22.91, -43.17, 'America/Sao_Paulo'],
      ['manaus', 'Manaus, Amazon', -3.12, -60.02, 'America/Manaus'],
      ['puntaarenas', 'Punta Arenas, Chile', -53.16, -70.91, 'America/Punta_Arenas'],
      ['easter', 'Easter Island', -27.11, -109.35, 'Pacific/Easter'],
      ['galapagos', 'Galápagos Islands', -0.74, -90.31, 'Pacific/Galapagos']
    ] },
    { id: 'eu', name: 'EUROPE', places: [
      ['greenwich', 'Greenwich, London', 51.48, 0.00, 'Europe/London'],
      ['reykjavik', 'Reykjavík, Iceland', 64.15, -21.94, 'Atlantic/Reykjavik'],
      ['paris', 'Paris, France', 48.86, 2.35, 'Europe/Paris'],
      ['padua', 'Padua, Italy', 45.41, 11.88, 'Europe/Rome'],
      ['rome', 'Rome, Italy', 41.90, 12.50, 'Europe/Rome'],
      ['madrid', 'Madrid, Spain', 40.42, -3.70, 'Europe/Madrid'],
      ['lapalma', 'La Palma, Canary Islands', 28.76, -17.89, 'Atlantic/Canary'],
      ['berlin', 'Berlin, Germany', 52.52, 13.40, 'Europe/Berlin'],
      ['athens', 'Athens, Greece', 37.98, 23.73, 'Europe/Athens'],
      ['stockholm', 'Stockholm, Sweden', 59.33, 18.07, 'Europe/Stockholm'],
      ['tromso', 'Tromsø, Norway (Arctic)', 69.65, 18.96, 'Europe/Oslo'],
      ['moscow', 'Moscow, Russia', 55.76, 37.62, 'Europe/Moscow']
    ] },
    { id: 'af', name: 'AFRICA + MIDDLE EAST', places: [
      ['giza', 'Giza, Egypt (pyramids)', 29.98, 31.13, 'Africa/Cairo'],
      ['marrakesh', 'Marrakesh, Morocco', 31.63, -8.01, 'Africa/Casablanca'],
      ['lagos', 'Lagos, Nigeria', 6.52, 3.38, 'Africa/Lagos'],
      ['nairobi', 'Nairobi, Kenya', -1.29, 36.82, 'Africa/Nairobi'],
      ['kilimanjaro', 'Mount Kilimanjaro', -3.07, 37.35, 'Africa/Dar_es_Salaam'],
      ['windhoek', 'Namib Desert, Namibia', -24.73, 15.29, 'Africa/Windhoek'],
      ['sutherland', 'Sutherland, South Africa', -32.38, 20.81, 'Africa/Johannesburg'],
      ['capetown', 'Cape Town, South Africa', -33.92, 18.42, 'Africa/Johannesburg'],
      ['madagascar', 'Antananarivo, Madagascar', -18.88, 47.51, 'Indian/Antananarivo'],
      ['jerusalem', 'Jerusalem', 31.77, 35.21, 'Asia/Jerusalem'],
      ['dubai', 'Dubai, UAE', 25.20, 55.27, 'Asia/Dubai'],
      ['tehran', 'Tehran, Iran', 35.69, 51.39, 'Asia/Tehran']
    ] },
    { id: 'as', name: 'ASIA', places: [
      ['delhi', 'New Delhi, India', 28.61, 77.21, 'Asia/Kolkata'],
      ['mumbai', 'Mumbai, India', 19.08, 72.88, 'Asia/Kolkata'],
      ['kathmandu', 'Kathmandu, Nepal', 27.72, 85.32, 'Asia/Kathmandu'],
      ['ulaanbaatar', 'Ulaanbaatar, Mongolia', 47.89, 106.91, 'Asia/Ulaanbaatar'],
      ['beijing', 'Beijing, China', 39.90, 116.40, 'Asia/Shanghai'],
      ['kaifeng', 'Kaifeng, China', 34.80, 114.31, 'Asia/Shanghai'],
      ['hongkong', 'Hong Kong', 22.32, 114.17, 'Asia/Hong_Kong'],
      ['bangkok', 'Bangkok, Thailand', 13.76, 100.50, 'Asia/Bangkok'],
      ['singapore', 'Singapore', 1.35, 103.82, 'Asia/Singapore'],
      ['manila', 'Manila, Philippines', 14.60, 120.98, 'Asia/Manila'],
      ['seoul', 'Seoul, South Korea', 37.57, 126.98, 'Asia/Seoul'],
      ['tokyo', 'Tokyo, Japan', 35.68, 139.69, 'Asia/Tokyo']
    ] },
    { id: 'oc', name: 'OCEANIA + POLES', places: [
      ['sydney', 'Sydney, Australia', -33.87, 151.21, 'Australia/Sydney'],
      ['sidingspring', 'Siding Spring, Australia', -31.27, 149.07, 'Australia/Sydney'],
      ['melbourne', 'Melbourne, Australia', -37.81, 144.96, 'Australia/Melbourne'],
      ['perth', 'Perth, Australia', -31.95, 115.86, 'Australia/Perth'],
      ['uluru', 'Uluru, Australia', -25.34, 131.04, 'Australia/Darwin'],
      ['auckland', 'Auckland, New Zealand', -36.85, 174.76, 'Pacific/Auckland'],
      ['tekapo', 'Lake Tekapo, New Zealand', -44.00, 170.48, 'Pacific/Auckland'],
      ['fiji', 'Suva, Fiji', -18.14, 178.44, 'Pacific/Fiji'],
      ['svalbard', 'Svalbard (Arctic)', 78.22, 15.65, 'Arctic/Longyearbyen'],
      ['northpole', 'The North Pole', 89.99, 0, 'UTC'],
      ['mcmurdo', 'McMurdo Station, Antarctica', -77.85, 166.67, 'Antarctica/McMurdo'],
      ['southpole', 'The South Pole', -89.99, 0, 'UTC']
    ] }
  ];
  var CITIES = [];
  REGIONS.forEach(function (r) { r.places = r.places.map(function (p) { var o = { id: p[0], name: p[1], lat: p[2], lon: p[3], tz: p[4], region: r.id }; CITIES.push(o); return o; }); });

  /* Time trips: [id, button text, place id, astronomical year (0 = 1 BC), month, day, hour, minute, line].
     Dates are on today's (Gregorian) calendar, the way the engine counts days. */
  var TRIPS = [
    ['pyramids', 'PYRAMIDS\n2560 BC', 'giza', -2559, 6, 21, 22, 0, 'Giza, about 2560 BC. Look north: the North Star then was Thuban, in Draco, not Polaris. Earth\u2019s wobbling axis (precession) has moved the pole since.'],
    ['crab', 'NEW STAR\nAD 1054', 'kaifeng', 1054, 7, 10, 4, 30, 'Before dawn in July 1054, astronomers in China recorded a \u201cguest star\u201d in Taurus, bright enough to see by day. Its leftovers are the Crab Nebula.'],
    ['galileo', 'GALILEO\n1610', 'padua', 1610, 1, 7, 19, 0, 'Padua, 7 January 1610: Galileo pointed his small telescope at Jupiter and saw three little \u201cstars\u201d beside it. They turned out to be moons going around Jupiter.'],
    ['apollo', 'MOON WALK\n1969', 'houston', 1969, 7, 20, 22, 0, 'Houston, 20 July 1969, at 10 PM: Neil Armstrong had just stepped onto the Moon, which hung low in the western sky as a fat crescent.'],
    ['y3000', 'YEAR\n3000', 'columbus', 3000, 1, 1, 21, 0, 'New Year\u2019s night, AD 3000. Polaris is still near the pole, but drifting away; in about 12,000 years Vega takes its place.']
  ];

  /* Spotlight pictures. img: hosted in theatre-img/ (small Quest-friendly copies).
     lic: PD = NASA image, not copyrighted in the US (NASA media guidelines); CC-BY = Creative Commons Attribution 4.0.
     fov: field of view in degrees for the live survey close-up (CDS hips2fits), for deep-sky objects. */
  var SPOT = [
    { id: 'Sun', kind: 'body', img: 'sun.jpg', lic: 'PD', credit: 'NASA/GSFC/Solar Dynamics Observatory', src: 'https://images.nasa.gov/details/PIA26681',
      line: 'Our star, in ultraviolet light from NASA\u2019s Solar Dynamics Observatory, which watches the Sun all day, every day. A million Earths would fit inside it. Never look at the real Sun.' },
    { id: 'Moon', kind: 'body', img: 'moon.jpg', lic: 'PD', credit: 'NASA (Apollo 17 crew, photo AS17-152-23311)', src: 'https://images.nasa.gov/details/as17-152-23311',
      line: 'The Moon, photographed by the Apollo 17 astronauts on their way home in December 1972. They could see part of the far side, which never faces Earth. Its light takes just over one second to reach us.' },
    { id: 'Mercury', kind: 'body', img: 'mercury.jpg', lic: 'PD', credit: 'NASA/Johns Hopkins University Applied Physics Laboratory/Carnegie Institution of Washington', src: 'https://images.nasa.gov/details/PIA15162',
      line: 'Mercury, the smallest planet, photographed by NASA\u2019s MESSENGER spacecraft, which orbited it from 2011 to 2015. It is covered in craters, a lot like our Moon.' },
    { id: 'Venus', kind: 'body', img: 'venus.jpg', lic: 'PD', credit: 'NASA/JPL-Caltech (Mariner 10, reprocessed 2020)', src: 'https://images.nasa.gov/details/PIA23791',
      line: 'Venus, photographed by Mariner 10 in 1974. Those clouds are made of sulfuric acid, and the ground underneath is hot enough to melt lead.' },
    { id: 'Mars', kind: 'body', img: 'mars.jpg', lic: 'PD', credit: 'NASA/JPL-Caltech/USGS, Viking Orbiter MDIM 2.1 colour mosaic; NASA/GSFC, Mars Global Surveyor MOLA elevation (relief)', src: 'https://astrogeology.usgs.gov/search/map/mars_viking_mdim21_global_mosaic_232m',
      globe: { map: 'mars-color-4096.jpg', bump: 'mars-bump-2048.jpg', lon: -55, lat: 14, bumpScale: 5, fallbackCredit: 'NASA and the Hubble Heritage Team (STScI/AURA); J. Bell (Cornell), P. James (U. Toledo), M. Wolff (SSI), A. Lubenow (STScI), J. Neubert (MIT/Cornell)' },
      line: 'Mars as a globe, built from Viking orbiter photographs and laser-altimeter heights from Mars Global Surveyor. Look for the long scar of Valles Marineris and the giant volcanoes of Tharsis, with Olympus Mons the tallest in the solar system.' },
    { id: 'Jupiter', kind: 'body', img: 'jupiter.jpg', lic: 'CC-BY', credit: 'NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley)', src: 'https://esahubble.org/images/heic1914a/',
      line: 'Jupiter, by the Hubble Space Telescope in 2019. The orange oval is the Great Red Spot, a storm wider than Earth that has been blowing for more than 150 years.' },
    { id: 'Saturn', kind: 'body', img: 'saturn.jpg', lic: 'CC-BY', credit: 'NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley)', src: 'https://esahubble.org/images/heic1917a/',
      line: 'Saturn, by Hubble in 2019. The rings are billions of chunks of ice, from grains of sand to the size of a house, spread wider than the planet but mostly only tens of metres thick.' },
    { id: 'Uranus', kind: 'body', img: 'uranus.jpg', lic: 'CC-BY', credit: 'NASA, ESA, CSA, STScI, J. DePasquale (STScI)', src: 'https://esawebb.org/images/weic2310a/',
      line: 'Uranus, by the James Webb Space Telescope in infrared light, which shows its faint rings. Uranus is tipped on its side, so it rolls around the Sun like a ball.' },
    { id: 'Neptune', kind: 'body', img: 'neptune.jpg', lic: 'CC-BY', credit: 'NASA, ESA, CSA, and STScI', src: 'https://esawebb.org/images/weic2214a/',
      line: 'Neptune, by the James Webb Space Telescope in 2022. Webb caught its thin rings, the clearest view of them since Voyager 2 flew past in 1989.' },
    { id: 'M31', kind: 'deep', img: 'm31.jpg', lic: 'PD', credit: 'NASA/JPL/California Institute of Technology (GALEX)', src: 'https://images.nasa.gov/details/PIA04921', fov: 4,
      line: 'The Andromeda Galaxy in ultraviolet light, from NASA\u2019s GALEX space telescope. The blue glow is hot young stars. The light you see tonight left it about 2.5 million years ago.' },
    { id: 'M45', kind: 'deep', img: 'm45.jpg', lic: 'CC-BY', credit: 'NASA, ESA and AURA/Caltech (Palomar Observatory sky survey); cropped', src: 'https://esahubble.org/images/opo0420a/', fov: 2.5,
      line: 'The Pleiades, or Seven Sisters, from the Palomar Observatory sky survey. The blue haze is dust reflecting starlight, like fog around a street lamp.' },
    { id: 'M42', kind: 'deep', img: 'm42.jpg', lic: 'CC-BY', credit: 'NASA, ESA, M. Robberto (Space Telescope Science Institute/ESA) and the Hubble Space Telescope Orion Treasury Project Team', src: 'https://esahubble.org/images/heic0601a/', fov: 1.5,
      line: 'The Orion Nebula, by the Hubble Space Telescope: a giant cloud of gas and dust where new stars are being born right now, about 1,300 light-years away.' },
    { id: 'M13', kind: 'deep', img: 'm13.jpg', lic: 'CC-BY', credit: 'ESA/Hubble and NASA', src: 'https://esahubble.org/images/potw1011a/', fov: 0.5,
      line: 'The crowded middle of the Hercules Cluster, by Hubble: hundreds of thousands of stars about 12 billion years old. In 1974 a radio message from Earth was beamed toward it.' },
    { id: 'M8', kind: 'deep', img: 'm8.jpg', lic: 'CC-BY', credit: 'ESO/VPHAS+ team', src: 'https://www.eso.org/public/images/eso1403a/', fov: 1.5,
      line: 'The Lagoon Nebula, from ESO\u2019s VLT Survey Telescope in Chile. The pink glow is hydrogen gas lit up by hot young stars.' },
    { id: 'N869', kind: 'deep', img: 'n869.jpg', lic: 'CC-BY', credit: 'ESO/S. Brunier', src: 'https://www.eso.org/public/images/b02/', fov: 2,
      line: 'The Double Cluster in Perseus: two families of young stars side by side, about 7,500 light-years away. Binoculars show both at once.' },
    { id: 'M33', kind: 'deep', img: 'm33.jpg', lic: 'CC-BY', credit: 'ESO', src: 'https://www.eso.org/public/images/eso1424a/', fov: 1.5,
      line: 'The Triangulum Galaxy, from ESO\u2019s VLT Survey Telescope. It is the third-biggest galaxy in our Local Group, after Andromeda and our own Milky Way.' },
    { id: 'N5139', kind: 'deep', img: 'n5139.jpg', lic: 'CC-BY', credit: 'ESO', src: 'https://www.eso.org/public/images/eso0844a/', fov: 1,
      line: 'Omega Centauri, from ESO\u2019s La Silla Observatory: the biggest ball of stars in our galaxy, with millions of stars packed together.' },
    { id: 'N104', kind: 'deep', img: 'n104.jpg', lic: 'CC-BY', credit: 'ESO', src: 'https://www.eso.org/public/images/eso0620a/', fov: 0.8,
      line: '47 Tucanae, from ESO\u2019s La Silla Observatory: a huge ball of old stars that sits beside the Small Magellanic Cloud in the far southern sky.' },
    { id: 'M44', kind: 'deep', img: null, fov: 2,
      line: 'The Beehive Cluster: a fuzzy patch to the eye that turns into dozens of stars in binoculars. This picture comes live from a sky survey archive.' },
    { id: 'M7', kind: 'deep', img: null, fov: 2,
      line: 'The Ptolemy Cluster near Scorpius\u2019s tail, written about almost 2,000 years ago. This picture comes live from a sky survey archive.' },
    { id: 'M41', kind: 'deep', img: null, fov: 1.2,
      line: 'M41, a cluster of stars just south of Sirius. This picture comes live from a sky survey archive.' }
  ];

  /* Whole-sky pictures for the dome. frame: 'gal' = galactic longitude/latitude, 'eq' = J2000 RA/Dec,
     both plate carree with longitude increasing to the LEFT and 0 at the centre. */
  var CDS = 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits';
  var CDS_BIS = 'https://alaskybis.cds.unistra.fr/hips-image-services/hips2fits';
  function cdsAll(hips) { return '?hips=' + encodeURIComponent(hips) + '&width=4096&height=2048&projection=CAR&fov=360&ra=0&dec=0&coordsys=icrs&format=jpg'; }
  var SURVEYS = [
    { id: 'eso', name: 'MILKY WAY PHOTO', sub: 'hosted', frame: 'gal', url: 'theatre-img/sky-eso-milky-way-4096.jpg', gain: 1.25, black: 0.03,
      credit: 'ESO/S. Brunier, \u201cThe Milky Way panorama\u201d (CC BY 4.0)', note: 'Photographed with a camera from dark sites in Chile and the Canary Islands, 2008\u20132009.' },
    { id: 'mellinger', name: 'MELLINGER', sub: 'live', frame: 'eq', live: true, hips: 'CDS/P/Mellinger/color', gain: 1.15, black: 0.11,
      credit: 'Axel Mellinger, Milky Way Panorama (\u00a9 A. Mellinger, served by CDS, Strasbourg, not copied here)', note: '70 photos taken over 22 months from South Africa, Texas and Michigan.' },
    { id: 'dss2', name: 'DSS2 PLATES', sub: 'live', frame: 'eq', live: true, hips: 'CDS/P/DSS2/color', gain: 2.0, black: 0.02,
      credit: 'Digitized Sky Survey, STScI/NASA; coloured and served by CDS, Strasbourg', note: 'Big glass photo plates from the Palomar and UK Schmidt telescopes.' },
    { id: '2mass', name: '2MASS INFRARED', sub: 'live', frame: 'eq', live: true, hips: 'CDS/P/2MASS/color', gain: 1.25, black: 0.03,
      credit: '2MASS: University of Massachusetts & IPAC/Caltech (NASA, NSF); served by CDS, Strasbourg', note: 'Infrared light sees through dust, so the middle of the Milky Way shines through.' }
  ];
  SURVEYS.forEach(function (s) { if (s.live) { s.url = CDS + cdsAll(s.hips); s.urlBis = CDS_BIS + cdsAll(s.hips); } });
  function cutoutUrl(raDeg, dec, fov, bis) {
    var hips = fov > 2.2 ? 'CDS/P/Mellinger/color' : 'CDS/P/DSS2/color';
    return (bis ? CDS_BIS : CDS) + '?hips=' + encodeURIComponent(hips) + '&width=768&height=768&projection=TAN&fov=' + fov.toFixed(2) +
      '&ra=' + raDeg.toFixed(4) + '&dec=' + dec.toFixed(4) + '&coordsys=icrs&format=jpg';
  }
  function cutoutCredit(fov) { return fov > 2.2 ? 'Live from CDS, Strasbourg: Mellinger Milky Way Panorama (\u00a9 A. Mellinger)' : 'Live from CDS, Strasbourg: Digitized Sky Survey (STScI/NASA)'; }

  var api = { REGIONS: REGIONS, CITIES: CITIES, TRIPS: TRIPS, SPOT: SPOT, SURVEYS: SURVEYS, cutoutUrl: cutoutUrl, cutoutCredit: cutoutCredit };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.THEATRE_DATA = api;
})(this);
