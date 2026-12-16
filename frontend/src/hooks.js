import { useCallback, useEffect, useState } from 'react'
import { get } from './api'

/** Load data from a GET endpoint; returns {data, error, loading, reload, setData}. */
export function useFetch(path, query, deps = []) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const key = JSON.stringify(query || {})
  const load = useCallback(() => {
    if (!path) return
    setLoading(true)
    get(path, query).then((d) => { setData(d); setError(null) }).catch(setError).finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key, ...deps])
  useEffect(load, [load])
  return { data, error, loading, reload: load, setData }
}

let metaCache = null
export function useMeta() {
  const [meta, setMeta] = useState(metaCache)
  useEffect(() => {
    if (metaCache) return
    Promise.all([get('/meta'), get('/locations')]).then(([m, locations]) => {
      metaCache = { ...m, locations }
      setMeta(metaCache)
    })
  }, [])
  return meta
}
