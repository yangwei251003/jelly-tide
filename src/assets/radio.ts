import voice from '../art/alarm.mp3?url'

const files = import.meta.glob<string>('../art/radio/*.mp3', {
  eager: true,
  import: 'default',
  query: '?url',
})
export const recording = (name: string) => (name === 'alarm' ? voice : files[`../art/radio/${name}.mp3`])
