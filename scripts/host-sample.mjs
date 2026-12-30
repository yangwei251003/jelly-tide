import { cpus } from 'node:os'

// Sample aggregate host time outside the animation loop. It includes the
// browser and unrelated work. No process name, command line or device ID.
function clock() {
  return cpus().reduce(
    ([idle, total], { times: t }) => [idle + t.idle, total + t.user + t.nice + t.sys + t.idle + t.irq],
    [0, 0],
  )
}

export async function withHostLoad(sample) {
  const [idle, total] = clock()
  const result = await sample()
  const [idleEnd, totalEnd] = clock()
  const duration = totalEnd - total
  const busy = duration - (idleEnd - idle)
  const hostCpuPercent =
    duration > 0 && busy >= 0 && busy <= duration ? +((100 * busy) / duration).toFixed(1) : null
  return { ...result, hostCpuPercent }
}
