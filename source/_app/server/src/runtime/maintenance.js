import { recoverOperations } from '../../../../_shared/server/shared/files/upload/requestTracking.js'
import {
  migrateStorageKeys,
  processCleanupBatch,
  quarantineOrphans,
  purgeExpiredQuarantine,
  pruneOperationalRecords,
} from '../../../../_shared/server/shared/files/storage/service.js'
import {
  purgeUploadSessions,
  recoverUploadSessions,
} from '../../../../_shared/server/shared/files/upload/uploadSessions.js'

export function recoverApplicationState() {
  recoverOperations()
  recoverUploadSessions()
  migrateStorageKeys()
  processCleanupBatch()
  purgeExpiredQuarantine()
  pruneOperationalRecords()
}

export function startBackgroundMaintenance() {
  const routine = setInterval(() => {
    try {
      purgeUploadSessions()
      processCleanupBatch()
    } catch (error) {
      console.error('后台维护失败', error.message)
    }
  }, 30_000)
  routine.unref()

  let sweeping = false
  async function sweepStorage() {
    if (sweeping) return
    sweeping = true
    try {
      purgeExpiredQuarantine()
      await quarantineOrphans()
      pruneOperationalRecords()
    } catch (error) {
      console.error('存储隔离维护失败', error.message)
    } finally {
      sweeping = false
    }
  }
  void sweepStorage()
  const storageSweep = setInterval(sweepStorage, 3_600_000)
  storageSweep.unref()

  return [routine, storageSweep]
}
