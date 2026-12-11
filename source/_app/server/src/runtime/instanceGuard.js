import { config } from '../config.js'
import { acquireInstanceLease } from './instanceLease.js'

export const instanceLease =
  process.env.NODE_ENV === 'test' ? null : acquireInstanceLease(config.dataDir)

if (instanceLease) process.once('exit', instanceLease.release)
