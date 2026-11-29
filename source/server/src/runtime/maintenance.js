import { recoverOperations } from '../shared/files/upload/requestTracking.js'
import {
  migrateStorageKeys,
  processCleanupBatch,
  quarantineOrphans,
  purgeExpiredQuarantine,
  pruneOperationalRecords,
} from '../shared/files/storage/service.js'
import { publishDueNotices } from '../modules/notices/service.js'
import { purgeUploadSessions, recoverUploadSessions } from '../shared/files/upload/uploadSessions.js'

export function recoverApplicationState() {
  recoverOperations()
  recoverUploadSessions()
  migrateStorageKeys()
  processCleanupBatch()
  purgeExpiredQuarantine()
  pruneOperationalRecords()
  quarantineOrphans()
}

export function startBackgroundMaintenance() {
  const routine = setInterval(() => {
    try {
      publishDueNotices()
      purgeUploadSessions()
      processCleanupBatch()
    } catch (error) {
      console.error('后台维护失败', error.message)
    }
  }, 30_000)
  routine.unref()

  const storageSweep = setInterval(() => {
    try {
      purgeExpiredQuarantine()
      quarantineOrphans()
      pruneOperationalRecords()
    } catch (error) {
      console.error('存储隔离维护失败', error.message)
    }
  }, 3_600_000)
  storageSweep.unref()

  publishDueNotices()
  return [routine, storageSweep]
}
