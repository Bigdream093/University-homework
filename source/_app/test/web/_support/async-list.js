import test from 'node:test'

import assert from 'node:assert/strict'

import { effectScope } from 'vue'

import { useAsyncList } from '../../../../_shared/web/shared/ui/list/useAsyncList.js'

function fixture(t) {
  const requests = [],
    commits = [],
    scope = effectScope()
  const list = scope.run(() =>
    useAsyncList(
      (signal) =>
        new Promise((resolve, reject) => {
          requests.push({ signal, resolve, reject })
        }),
      { onLoaded: (data) => commits.push(data) },
    ),
  )
  t.after(() => scope.stop())
  return { list, requests, commits, scope }
}

export { test, assert, effectScope, useAsyncList, fixture }
