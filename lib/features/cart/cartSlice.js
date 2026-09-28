import { createSlice } from '@reduxjs/toolkit'

const cartSlice = createSlice({
    name: 'cart',
    initialState: {
        total: 0,
        cartItems: {},
        isHydrated: false,
    },
    reducers: {
        hydrateCart: (state, action) => {
            const savedItems = action.payload && typeof action.payload === 'object' && !Array.isArray(action.payload)
                ? action.payload
                : {}
            const cartItems = {}

            for (const [productId, quantity] of Object.entries(savedItems)) {
                const parsedQuantity = Number(quantity)
                if (productId && Number.isSafeInteger(parsedQuantity) && parsedQuantity > 0) {
                    cartItems[productId] = parsedQuantity
                }
            }

            for (const [productId, quantity] of Object.entries(state.cartItems)) {
                cartItems[productId] = (cartItems[productId] || 0) + quantity
            }

            state.cartItems = cartItems
            state.total = Object.values(cartItems).reduce((sum, quantity) => sum + quantity, 0)
            state.isHydrated = true
        },
        addToCart: (state, action) => {
            const { productId } = action.payload
            if (state.cartItems[productId]) {
                state.cartItems[productId]++
            } else {
                state.cartItems[productId] = 1
            }
            state.total += 1
        },
        removeFromCart: (state, action) => {
            const { productId } = action.payload
            if (state.cartItems[productId]) {
                state.cartItems[productId]--
                if (state.cartItems[productId] === 0) {
                    delete state.cartItems[productId]
                }
            }
            state.total -= 1
        },
        deleteItemFromCart: (state, action) => {
            const { productId } = action.payload
            state.total -= state.cartItems[productId] ? state.cartItems[productId] : 0
            delete state.cartItems[productId]
        },
        clearCart: (state) => {
            state.cartItems = {}
            state.total = 0
        },
    }
})

export const { hydrateCart, addToCart, removeFromCart, clearCart, deleteItemFromCart } = cartSlice.actions

export default cartSlice.reducer
