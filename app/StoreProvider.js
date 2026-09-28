'use client'
import {createElement, useEffect, useRef} from 'react'
import {Provider} from 'react-redux'
import {makeStore} from '../lib/store'
import {hydrateCart} from '../lib/features/cart/cartSlice'

const CART_STORAGE_KEY = 'nexa-cart'

export default function StoreProvider({children}) {
  const storeRef = useRef(null)
  const didHydrateCartRef = useRef(false)
  if (storeRef.current == null) {
    storeRef.current = makeStore()
  }

  useEffect(() => {
    const store = storeRef.current

    if (!didHydrateCartRef.current) {
      didHydrateCartRef.current = true
      try {
        const savedCart = window.localStorage.getItem(CART_STORAGE_KEY)
        store.dispatch(hydrateCart(savedCart ? JSON.parse(savedCart) : {}))
      } catch {
        store.dispatch(hydrateCart({}))
      }
    }

    return store.subscribe(() => {
      try {
        window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(store.getState().cart.cartItems))
      } catch {
        // Storage can be unavailable in private or restricted browsing contexts.
      }
    })
  }, [])

  return createElement(Provider, {store: storeRef.current}, children)
}
