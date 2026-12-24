import { groundDistance, type Place } from './terrain';

export interface Monument extends Place {
  name: string;
  footprint: [number, number][];
  height: number;
  model: URL;
}

// Public domain (CC0) models from https://3dmr.eu, facing north, in metres.
export const MONUMENTS: Monument[] = [
  {
    name: 'Arc de Triomphe',
    lng: 2.2950373,
    lat: 48.8737774,
    footprint: [[-28, -20], [2, -34], [24, 7], [28, 20], [-2, 35], [-10, 22]],
    height: 50,
    model: new URL('../models/arc-de-triomphe.glb', import.meta.url)
  },
  {
    name: 'Big Ben',
    lng: -0.1245735,
    lat: 51.5007005,
    footprint: [[-13, -11], [2, -14], [11, -13], [14, 2], [13, 11], [-2, 14], [-11, 13], [-14, -2]],
    height: 96,
    model: new URL('../models/big-ben.glb', import.meta.url)
  },
  {
    name: 'Brandenburg Gate',
    lng: 13.3777025,
    lat: 52.5162749,
    footprint: [[-12, 21], [-8, -22], [-6, -24], [6, -23], [11, -21], [12, -16], [6, 24], [5, 24]],
    height: 26,
    model: new URL('../models/brandenburg-gate.glb', import.meta.url)
  },
  {
    name: 'Brooklyn Bridge',
    lng: -73.9963554,
    lat: 40.7056893,
    footprint: [[-405, 397], [-182, 157], [163, -203], [378, -427], [384, -421], [402, -404], [407, -399], [182, -160], [-162, 201], [-352, 398], [-377, 424], [-385, 417]],
    height: 83,
    model: new URL('../models/brooklyn-bridge.glb', import.meta.url)
  },
  {
    name: 'Burj Khalifa',
    lng: 55.274157,
    lat: 25.1972079,
    footprint: [[-78, 59], [-22, -75], [-9, -99], [90, 39]],
    height: 828,
    model: new URL('../models/burj-khalifa.glb', import.meta.url)
  },
  {
    name: 'Château de Chambord',
    lng: 1.5171805,
    lat: 47.6161044,
    footprint: [[-96, -22], [-29, -98], [-15, -99], [95, -4], [99, 7], [97, 12], [33, 87], [28, 91], [17, 90], [-20, 61], [-92, -6], [-97, -13]],
    height: 55,
    model: new URL('../models/chateau-de-chambord.glb', import.meta.url)
  },
  {
    name: 'Chrysler Building',
    lng: -73.9753613,
    lat: 40.7516182,
    footprint: [[-47, -16], [4, -46], [12, -40], [47, 3], [51, 12], [-13, 46], [-24, 28]],
    height: 319,
    model: new URL('../models/chrysler-building.glb', import.meta.url)
  },
  {
    name: 'CN Tower',
    lng: -79.3870872,
    lat: 43.6425896,
    footprint: [[-34, 9], [-26, -14], [-17, -24], [1, -35], [8, -35], [26, -14], [29, -7], [30, 19], [26, 24], [6, 29], [-6, 29], [-11, 27], [-31, 17]],
    height: 553,
    model: new URL('../models/cn-tower.glb', import.meta.url)
  },
  {
    name: 'Colosseum',
    lng: 12.4923463,
    lat: 41.8902669,
    footprint: [[-98, 26], [-71, -44], [-24, -76], [31, -78], [60, -63], [96, -32], [87, 21], [63, 51], [6, 77], [-43, 74], [-75, 58]],
    height: 49,
    model: new URL('../models/colosseum.glb', import.meta.url)
  },
  {
    name: 'Eiffel Tower',
    lng: 2.2945007,
    lat: 48.8582604,
    footprint: [[-91, 0], [-75, -18], [-18, -75], [0, -91], [91, 0], [75, 18], [18, 75], [0, 91]],
    height: 300,
    model: new URL('../models/eiffel-tower.glb', import.meta.url)
  },
  {
    name: 'Empire State Building',
    lng: -73.9856588,
    lat: 40.748442,
    footprint: [[-77, 5], [46, -61], [77, -5], [-45, 62], [-76, 9]],
    height: 443,
    model: new URL('../models/empire-state-building.glb', import.meta.url)
  },
  {
    name: 'Flatiron Building',
    lng: -73.9896529,
    lat: 40.7410024,
    footprint: [[-22, -18], [-21, -19], [3, -33], [6, -33], [8, -32], [16, 34], [14, 38], [12, 39], [8, 39], [7, 38], [-23, -15]],
    height: 94,
    model: new URL('../models/flatiron-building.glb', import.meta.url)
  },
  {
    name: 'Gateway Arch',
    lng: -90.1849346,
    lat: 38.6246989,
    footprint: [[-43, -105], [-26, -110], [36, 85], [19, 90]],
    height: 192,
    model: new URL('../models/gateway-arch.glb', import.meta.url)
  },
  {
    name: 'Golden Gate Bridge',
    lng: -122.4785742,
    lat: 37.8199053,
    footprint: [[-106, 975], [-105, 961], [16, -664], [75, -1014], [113, -1010], [107, -656], [-71, 964], [-73, 978]],
    height: 228,
    model: new URL('../models/golden-gate-bridge.glb', import.meta.url)
  },
  {
    name: 'Grand Palais',
    lng: 2.3123781,
    lat: 48.8661582,
    footprint: [[-91, -49], [-35, -117], [10, -127], [48, -124], [57, -117], [73, -31], [78, 24], [74, 105], [65, 115], [25, 125], [-18, 121], [-93, 61]],
    height: 71,
    model: new URL('../models/grand-palais.glb', import.meta.url)
  },
  {
    name: 'Great Pyramid of Giza',
    lng: 31.1342125,
    lat: 29.9791687,
    footprint: [[-117, -118], [117, -118], [117, 116], [-117, 116]],
    height: 147,
    model: new URL('../models/great-pyramid-of-giza.glb', import.meta.url)
  },
  {
    name: 'Hagia Sophia',
    lng: 28.9799727,
    lat: 41.0085368,
    footprint: [[-81, 0], [-74, -43], [-69, -48], [12, -83], [73, -25], [85, -7], [84, 4], [59, 37], [43, 50], [-6, 78], [-32, 78], [-71, 21], [-76, 13]],
    height: 72,
    model: new URL('../models/hagia-sophia.glb', import.meta.url)
  },
  {
    name: 'July Column',
    lng: 2.3691387,
    lat: 48.8531663,
    footprint: [[-14, -8], [-6, -14], [6, -15], [13, -8], [15, -5], [15, 5], [8, 13], [5, 15], [-7, 14], [-13, 9], [-16, 1]],
    height: 49,
    model: new URL('../models/july-column.glb', import.meta.url)
  },
  {
    name: 'Leaning Tower of Pisa',
    lng: 10.3966324,
    lat: 43.7230066,
    footprint: [[-13, -9], [-6, -17], [2, -18], [8, -15], [13, -9], [13, 6], [8, 12], [5, 14], [-5, 14], [-12, 9], [-13, 6]],
    height: 57,
    model: new URL('../models/leaning-tower-of-pisa.glb', import.meta.url)
  },
  {
    name: 'Lincoln Memorial',
    lng: -77.0501719,
    lat: 38.8892721,
    footprint: [[-33, -43], [30, -45], [41, -17], [41, 17], [30, 46], [-33, 44]],
    height: 31,
    model: new URL('../models/lincoln-memorial.glb', import.meta.url)
  },
  {
    name: 'Louvre Pyramid',
    lng: 2.3358526,
    lat: 48.8610127,
    footprint: [[-28, -14], [14, -28], [28, 12], [-12, 28]],
    height: 22,
    model: new URL('../models/louvre-pyramid.glb', import.meta.url)
  },
  {
    name: 'Luxor Obelisk',
    lng: 2.3211306,
    lat: 48.8654765,
    footprint: [[-9, -3], [3, -9], [9, 3], [-3, 9]],
    height: 32,
    model: new URL('../models/luxor-obelisk.glb', import.meta.url)
  },
  {
    name: 'Marina Bay Sands',
    lng: 103.8607226,
    lat: 1.2836965,
    footprint: [[-104, -137], [-88, -156], [-72, -162], [-59, -155], [-26, -110], [10, -55], [34, 7], [51, 56], [67, 109], [57, 160], [42, 165], [18, 125], [-101, -126]],
    height: 205,
    model: new URL('../models/marina-bay-sands.glb', import.meta.url)
  },
  {
    name: 'Millau Viaduct',
    lng: 3.0225631,
    lat: 44.0799985,
    footprint: [[-130, 1246], [-107, 848], [-92, 649], [-66, 351], [-46, 152], [-28, -50], [14, -357], [40, -556], [85, -854], [117, -1053], [152, -1252], [183, -1246], [-97, 1248]],
    height: 266,
    model: new URL('../models/millau-viaduct.glb', import.meta.url)
  },
  {
    name: 'Notre-Dame de la Garde',
    lng: 5.3712423,
    lat: 43.2839437,
    footprint: [[-30, 17], [-26, 7], [-13, -9], [8, -21], [15, -26], [19, -24], [26, -16], [29, -11], [23, -4], [-8, 24], [-20, 28], [-21, 28], [-28, 22], [-30, 18]],
    height: 69,
    model: new URL('../models/notre-dame-de-la-garde.glb', import.meta.url)
  },
  {
    name: 'Notre-Dame de Paris',
    lng: 2.3499096,
    lat: 48.8529729,
    footprint: [[-76, 16], [-74, 11], [3, -64], [11, -67], [14, -67], [57, -41], [68, -28], [70, -17], [70, -9], [68, -2], [59, 9], [11, 34], [-51, 57], [-56, 55]],
    height: 96,
    model: new URL('../models/notre-dame-de-paris.glb', import.meta.url)
  },
  {
    name: 'One World Trade Center',
    lng: -74.0131894,
    lat: 40.7129992,
    footprint: [[-48, -15], [17, -48], [50, 16], [-14, 49]],
    height: 541,
    model: new URL('../models/one-world-trade-center.glb', import.meta.url)
  },
  {
    name: 'Oriental Pearl Tower',
    lng: 121.4952621,
    lat: 31.2418937,
    footprint: [[-67, -9], [-66, -11], [-65, -12], [-63, -13], [40, -50], [44, -50], [45, -49], [46, -45], [27, 61], [25, 62], [23, 62], [21, 61], [-65, -6], [-66, -7]],
    height: 468,
    model: new URL('../models/oriental-pearl-tower.glb', import.meta.url)
  },
  {
    name: 'Palace of Versailles',
    lng: 2.1213808,
    lat: 48.8044725,
    footprint: [[-109, -8], [-86, -194], [-81, -198], [-35, -215], [-30, -216], [42, -56], [136, 179], [130, 186], [95, 200], [73, 202], [-69, 91], [-75, 81], [-95, 34], [-106, 4]],
    height: 32,
    model: new URL('../models/palace-of-versailles.glb', import.meta.url)
  },
  {
    name: 'Panthéon',
    lng: 2.3461018,
    lat: 48.8461987,
    footprint: [[-67, -2], [-32, -37], [-24, -43], [-1, -51], [9, -51], [41, -43], [53, -33], [63, -2], [59, 12], [36, 36], [16, 46], [-3, 48], [-53, 42]],
    height: 92,
    model: new URL('../models/pantheon.glb', import.meta.url)
  },
  {
    name: 'Parthenon',
    lng: 23.7266176,
    lat: 37.9715033,
    footprint: [[-45, 9], [-37, -29], [45, -9], [37, 29]],
    height: 19,
    model: new URL('../models/parthenon.glb', import.meta.url)
  },
  {
    name: 'Petit Palais',
    lng: 2.3149228,
    lat: 48.8660263,
    footprint: [[-46, -62], [-37, -68], [-21, -67], [42, -48], [49, -43], [55, 33], [51, 41], [-19, 72], [-29, 73], [-36, 69], [-48, 10], [-49, -7]],
    height: 42,
    model: new URL('../models/petit-palais.glb', import.meta.url)
  },
  {
    name: 'Pont du Gard',
    lng: 4.5353747,
    lat: 43.9472172,
    footprint: [[-112, 96], [-109, 93], [-40, 28], [-12, -1], [52, -53], [97, -92], [98, -92], [100, -89], [61, -42], [60, -41], [49, -31], [-30, 40], [-53, 59], [-108, 99]],
    height: 46,
    model: new URL('../models/pont-du-gard.glb', import.meta.url)
  },
  {
    name: 'Royal Chapel of Versailles',
    lng: 2.1221906,
    lat: 48.8050186,
    footprint: [[-30, -1], [2, -19], [13, -18], [18, -15], [21, -11], [22, -8], [23, 1], [21, 7], [19, 9], [15, 12], [-20, 23], [-23, 18], [-29, 4]],
    height: 42,
    model: new URL('../models/royal-chapel-of-versailles.glb', import.meta.url)
  },
  {
    name: 'Sacré-Cœur',
    lng: 2.3430194,
    lat: 48.8867725,
    footprint: [[-32, 9], [-27, -38], [-7, -52], [14, -51], [26, -40], [31, -35], [32, -21], [32, -6], [26, 31], [19, 41], [3, 57], [-13, 56], [-27, 34], [-31, 27]],
    height: 90,
    model: new URL('../models/sacre-coeur.glb', import.meta.url)
  },
  {
    name: 'Sagrada Família',
    lng: 2.1743378,
    lat: 41.4035367,
    footprint: [[-70, 12], [-45, -18], [-27, -36], [6, -61], [28, -52], [60, -20], [61, -16], [49, 22], [24, 48], [16, 54], [-28, 47], [-60, 27], [-70, 17]],
    height: 173,
    model: new URL('../models/sagrada-familia.glb', import.meta.url)
  },
  {
    name: "Saint Basil's Cathedral",
    lng: 37.6230884,
    lat: 55.7524933,
    footprint: [[-35, 17], [-25, -11], [-23, -16], [-5, -37], [-3, -36], [1, -34], [37, -8], [35, 1], [20, 23], [14, 29], [6, 32], [-29, 22], [-31, 21]],
    height: 62,
    model: new URL('../models/saint-basil-s-cathedral.glb', import.meta.url)
  },
  {
    name: 'Sainte-Chapelle',
    lng: 2.3450234,
    lat: 48.8553877,
    footprint: [[-26, 6], [-23, 0], [-22, -2], [0, -17], [9, -20], [16, -20], [21, -18], [24, -14], [26, -7], [25, -2], [21, 4], [-11, 20], [-18, 19]],
    height: 75,
    model: new URL('../models/sainte-chapelle.glb', import.meta.url)
  },
  {
    name: 'Space Needle',
    lng: -122.3493036,
    lat: 47.6205063,
    footprint: [[-27, -15], [-23, -21], [-12, -30], [4, -32], [16, -28], [27, -17], [32, -4], [27, 17], [19, 26], [5, 31], [-8, 30], [-17, 26], [-26, 17], [-31, 4]],
    height: 184,
    model: new URL('../models/space-needle.glb', import.meta.url)
  },
  {
    name: "St. Peter's Basilica",
    lng: 12.4537301,
    lat: 41.902154,
    footprint: [[-117, -2], [-89, -58], [-37, -83], [-31, -84], [-28, -84], [114, -60], [114, 19], [112, 62], [-30, 86], [-37, 85], [-94, 60], [-116, 8]],
    height: 137,
    model: new URL('../models/st-peter-s-basilica.glb', import.meta.url)
  },
  {
    name: 'Stonehenge',
    lng: -1.8261473,
    lat: 51.1788474,
    footprint: [[-49, 21], [-22, -11], [-10, -23], [41, -24], [42, -23], [64, 56], [60, 57], [-48, 23]],
    height: 7,
    model: new URL('../models/stonehenge.glb', import.meta.url)
  },
  {
    name: 'Sydney Opera House',
    lng: 151.2151244,
    lat: -33.8571126,
    footprint: [[-69, -76], [-34, -85], [20, -97], [36, -76], [70, 25], [77, 55], [72, 60], [65, 65], [17, 89], [-4, 95], [-18, 96], [-38, 92], [-43, 90], [-46, 79]],
    height: 63,
    model: new URL('../models/sydney-opera-house.glb', import.meta.url)
  },
  {
    name: 'Taipei 101',
    lng: 121.5644968,
    lat: 25.0339726,
    footprint: [[-69, -59], [-2, -71], [23, -72], [67, -70], [69, -43], [70, -1], [61, 66], [39, 68], [-66, 68], [-70, -30]],
    height: 508,
    model: new URL('../models/taipei-101.glb', import.meta.url)
  },
  {
    name: 'Taj Mahal',
    lng: 78.0420989,
    lat: 27.1750077,
    footprint: [[-57, -54], [-54, -57], [54, -57], [57, -54], [57, 54], [54, 57], [-54, 57], [-57, 54]],
    height: 73,
    model: new URL('../models/taj-mahal.glb', import.meta.url)
  },
  {
    name: 'The Pentagon',
    lng: -77.0559549,
    lat: 38.8710072,
    footprint: [[-220, -111], [-34, -214], [35, -243], [133, -157], [242, -42], [200, 70], [178, 114], [115, 216], [-39, 206], [-172, 174], [-212, -34]],
    height: 22,
    model: new URL('../models/the-pentagon.glb', import.meta.url)
  },
  {
    name: 'Tokyo Skytree',
    lng: 139.8107141,
    lat: 35.7100455,
    footprint: [[-36, -26], [-25, -26], [-4, -26], [36, -18], [41, -17], [30, 1], [5, 33], [-6, 44], [-19, 20], [-33, -17]],
    height: 634,
    model: new URL('../models/tokyo-skytree.glb', import.meta.url)
  },
  {
    name: 'Tower Bridge',
    lng: -0.0753419,
    lat: 51.5055426,
    footprint: [[-74, -150], [-55, -158], [-46, -145], [10, -58], [46, 28], [68, 128], [73, 149], [55, 157], [-13, 52], [-50, -32], [-71, -136]],
    height: 65,
    model: new URL('../models/tower-bridge.glb', import.meta.url)
  },
  {
    name: 'Transamerica Pyramid',
    lng: -122.4027858,
    lat: 37.7951663,
    footprint: [[-38, 27], [-31, -28], [-28, -37], [-27, -39], [-16, -38], [28, -32], [39, -28], [40, -27], [38, -4], [32, 25], [29, 38], [27, 39], [-17, 33], [-37, 29]],
    height: 260,
    model: new URL('../models/transamerica-pyramid.glb', import.meta.url)
  },
  {
    name: 'United States Capitol',
    lng: -77.0090014,
    lat: 38.8898134,
    footprint: [[-56, -19], [-48, -112], [-45, -118], [-25, -121], [15, -121], [37, -118], [62, -109], [62, 109], [37, 117], [15, 121], [-26, 121], [-45, 117], [-48, 112], [-56, 18]],
    height: 88,
    model: new URL('../models/united-states-capitol.glb', import.meta.url)
  },
  {
    name: 'Washington Monument',
    lng: -77.0352425,
    lat: 38.8894753,
    footprint: [[-13, -13], [12, -13], [12, 12], [-13, 12]],
    height: 170,
    model: new URL('../models/washington-monument.glb', import.meta.url)
  },
  {
    name: 'Willis Tower',
    lng: -87.6359606,
    lat: 41.8787349,
    footprint: [[-35, 29], [-32, -23], [-7, -25], [45, -22], [47, 3], [44, 55], [19, 57], [-33, 54]],
    height: 526,
    model: new URL('../models/willis-tower.glb', import.meta.url)
  }
];

export function monumentAt(place: Place): Monument | undefined {
  return MONUMENTS.find(monument => groundDistance(monument, place) < 70);
}
