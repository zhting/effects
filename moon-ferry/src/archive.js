// Keep the list lightweight. Only fetch a video when it is played or exported.
function openArchive() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('moon-ferry', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('works', { keyPath: 'id' })
      request.result.createObjectStore('videos')
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => {
      request.onsuccess = () => request.result.close()
      reject(new Error('Archive blocked'))
    }
    request.onsuccess = () => resolve(request.result)
  })
}

async function transact(stores, mode, run) {
  const db = await openArchive()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode)
      tx.onabort = () => reject(tx.error || new Error('Archive transaction aborted'))
      try {
        const request = run(tx)
        tx.oncomplete = () => resolve(request?.result)
      } catch (error) {
        tx.abort()
        reject(error)
      }
    })
  } finally {
    db.close()
  }
}

export function listWorks() {
  return transact(['works'], 'readonly', tx => tx.objectStore('works').getAll())
}

export function readVideo(id) {
  return transact(['videos'], 'readonly', tx => tx.objectStore('videos').get(id))
}

// The metadata and its video must either both commit or both roll back.
export function saveWork(work, video) {
  return transact(['works', 'videos'], 'readwrite', tx => {
    tx.objectStore('works').add(work)
    tx.objectStore('videos').add(video, work.id)
  })
}

export function deleteWork(id) {
  return transact(['works', 'videos'], 'readwrite', tx => {
    tx.objectStore('works').delete(id)
    tx.objectStore('videos').delete(id)
  })
}

export function renameWork(id, name) {
  return transact(['works'], 'readwrite', tx => {
    const store = tx.objectStore('works')
    const request = store.get(id)
    request.onsuccess = () => {
      // A different tab may have removed this work since the list was opened.
      if (!request.result) tx.abort()
      else store.put({ ...request.result, name })
    }
  })
}
