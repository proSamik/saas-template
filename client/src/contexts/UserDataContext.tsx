import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { useAuth } from './AuthContext'
import { authService } from '@/services/auth'

interface UserData {
  subscription: {
    status: string | null
    productId: number | null
    variantId: number | null
  }
}

interface UserDataContextType {
  userData: UserData | null
  loading: boolean
  error: string | null
  refreshUserData: () => Promise<void>
  clearUserData: () => void
  checkDirectApiResponse: () => Promise<any>
  updateUserDataFromApi: () => Promise<void>
}

const UserDataContext = createContext<UserDataContextType | undefined>(undefined)

export function UserDataProvider({ children }: { children: React.ReactNode }) {
  const { auth, isAuthenticated } = useAuth()
  const [userData, setUserData] = useState<UserData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  /**
   * Clear user data from state and cookies
   */
  const clearUserData = useCallback(() => {
    setUserData(null)
    document.cookie = 'userData=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; secure; samesite=strict'
  }, [])

  /**
   * Direct API call to check subscription status
   * Returns the raw API response for debugging purposes
   */
  const checkDirectApiResponse = useCallback(async () => {
    try {
      // Make direct API call to verify-user
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'
      const response = await fetch(`${apiUrl}/user/verify-user`, {
        credentials: 'include' // Include cookies for authentication
      })
      
      const data = await response.json()
      
      // Return the raw API response for any additional processing
      return data
    } catch (error) {
      throw error
    }
  }, [])

  /**
   * Update user data directly from API, bypassing normal flow
   * Useful for ensuring fresh data or troubleshooting
   */
  const updateUserDataFromApi = useCallback(async () => {
    try {
      // Get fresh data from API
      const apiData = await checkDirectApiResponse()
      
      // Create new userData with updated subscription details
      const updatedUserData = {
        subscription: {
          status: apiData.status || null,
          productId: apiData.product_id || null,
          variantId: apiData.variant_id || null
        }
      }
      
      // Update state
      setUserData(updatedUserData)
      
      // Update cookie
      document.cookie = `userData=${JSON.stringify(updatedUserData)}; path=/; max-age=3600; secure; samesite=strict`
      
      // No return value needed
    } catch (error) {
      throw error
    }
  }, [checkDirectApiResponse])

  /**
   * Fetch user data from API or cookies
   */
  const fetchUserData = useCallback(async () => {
    if (!isAuthenticated || !auth) {
      clearUserData()
      return
    }

    try {
      setLoading(true)
      setError(null)

      // Always try to fetch fresh data from API first
      try {
        const response = await authService.get('/user/verify-user')
        
        // Handle different response structures:
        // 1. If response.data exists and has the fields we need
        // 2. If response itself has the fields we need directly
        // 3. If neither works, treat as falsy
        let subscriptionData;
        
        if (response?.data?.status && (response.data.variant_id !== undefined || response.data.product_id !== undefined)) {
          // Case 1: Fields are in response.data
          subscriptionData = response.data;
        } else if (response?.status && (response.variant_id !== undefined || response.product_id !== undefined)) {
          // Case 2: Fields are directly in response
          subscriptionData = response;
        } else {
          // Case 3: Can't find valid data in either location
          subscriptionData = null;
        }
        
        // Verify we have valid subscription data to work with
        if (subscriptionData && subscriptionData.status) {
          // If API request is successful, update userData
          const newUserData = {
            subscription: {
              status: subscriptionData.status || null,
              productId: subscriptionData.product_id || null,
              variantId: subscriptionData.variant_id || null
            }
          }

          setUserData(newUserData)

          // Store in cookie for persistence
          document.cookie = `userData=${JSON.stringify(newUserData)}; path=/; max-age=3600; secure; samesite=strict`
        } else {
          clearUserData()
        }
        return
      } catch (apiError) {
        // If API request fails, try to get data from cookie as fallback
        const userDataCookie = document.cookie
          .split('; ')
          .find(row => row.startsWith('userData='))
        
        if (userDataCookie) {
          try {
            const cookieData = JSON.parse(decodeURIComponent(userDataCookie.split('=')[1]))
            setUserData(cookieData)
            return
          } catch (cookieError) {
            // If cookie parsing fails, clear it
            clearUserData()
            throw new Error('Failed to load user data from cookie')
          }
        } else {
          throw new Error('No user data available')
        }
      }
    } catch (err) {
      setError('Failed to fetch user data')
      clearUserData()
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated, auth, clearUserData])

  /**
   * Clear and fetch user data when auth state changes
   */
  useEffect(() => {
    if (isAuthenticated && auth) {
      // Clear existing data first to ensure fresh state
      clearUserData()
      fetchUserData()
    } else if (!isAuthenticated) {
      clearUserData()
    }
  }, [isAuthenticated, auth, fetchUserData, clearUserData])

  /**
   * Function to manually refresh user data
   */
  const refreshUserData = useCallback(async () => {
    await fetchUserData()
  }, [fetchUserData])

  return (
    <UserDataContext.Provider value={{ 
      userData, 
      loading, 
      error, 
      refreshUserData, 
      clearUserData,
      checkDirectApiResponse,
      updateUserDataFromApi: updateUserDataFromApi,
    }}>
      {children}
    </UserDataContext.Provider>
  )
}

export function useUserData() {
  const context = useContext(UserDataContext)
  if (context === undefined) {
    throw new Error('useUserData must be used within a UserDataProvider')
  }
  return context
} 