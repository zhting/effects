import stationPhoto from '../assets/station.webp?url'
import stationDepth from '../assets/station.bin?url'
import stationSegments from '../assets/station-segments.webp?url'
import greenhousePhoto from '../assets/greenhouse.webp?url'
import greenhouseDepth from '../assets/greenhouse.bin?url'
import greenhouseSegments from '../assets/greenhouse-segments.webp?url'
import workshopPhoto from '../assets/workshop.webp?url'
import workshopDepth from '../assets/workshop.bin?url'
import workshopSegments from '../assets/workshop-segments.webp?url'

export const photoAspect = 16 / 9
export const depthWidth = 528
export const depthHeight = 297
export const depthFar = 28
export const photoFov = 49
export const eyeHeight = 1.55

export const scenes = {
  station: {
    title: '潮汐观测站', english: 'TIDE STATION', place: '北堤 · 潮位监测室',
    photo: stationPhoto, depth: stationDepth, segments: stationSegments, focusDistance: 4.7, pitch: -2.59,
  },
  greenhouse: {
    title: '雨中温室', english: 'RAIN GREENHOUSE', place: '植物园 · 蕨类温室',
    photo: greenhousePhoto, depth: greenhouseDepth, segments: greenhouseSegments, focusDistance: 5.8, pitch: -.64,
  },
  workshop: {
    title: '陶艺工坊', english: 'CERAMICS STUDIO', place: '砖房 · 手作工坊',
    photo: workshopPhoto, depth: workshopDepth, segments: workshopSegments, focusDistance: 4.6, pitch: -2.19,
  },
} as const

export type SceneKey = keyof typeof scenes
export type SceneSource = typeof scenes[SceneKey]
