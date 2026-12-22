import type { Place } from './terrain';

export type Viewpoint = Place & { name: string };

export const VIEWPOINTS: Record<string, Viewpoint[]> = {
  'Mont Blanc': [
    { name: 'Le Brévent', lng: 6.8378, lat: 45.9339 },
    { name: 'Aiguille du Midi', lng: 6.8874, lat: 45.8793 },
    { name: 'Mont Chétif', lng: 6.9488, lat: 45.7996 }
  ],
  Zermatt: [
    { name: 'Gornergrat', lng: 7.7846, lat: 45.9832 },
    { name: 'Matterhorn', lng: 7.6586, lat: 45.9764 }
  ],
  'Grand Canyon': [
    { name: 'Mather Point', lng: -112.1075, lat: 36.0617 },
    { name: 'Bright Angel Point', lng: -112.0486, lat: 36.1936 }
  ],
  Yosemite: [
    { name: 'Glacier Point', lng: -119.5735, lat: 37.7276 },
    { name: 'Half Dome', lng: -119.5332, lat: 37.746 }
  ],
  Geirangerfjord: [
    { name: 'Dalsnibba', lng: 7.2706, lat: 62.0486 },
    { name: 'Geiranger', lng: 7.205, lat: 62.101 }
  ],
  Everest: [
    { name: 'Kala Patthar', lng: 86.8285, lat: 27.9958 },
    { name: 'Mount Everest', lng: 86.925, lat: 27.9881 }
  ]
};
