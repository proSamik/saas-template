'use client'

import { useUserData } from '@/contexts/UserDataContext'
import { Skeleton } from '@/components/ui/skeleton'
import { useState, useEffect } from 'react'
import PricingOverlay from '@/components/overlay/PricingOverlay'
/**
 * Main UserOverview component
 * Uses server-side authentication through actions.ts
 */
export default function UserOverview() {
  const { userData, loading, error, refreshUserData } = useUserData()
  
  const [mounted, setMounted] = useState(false)

  // Set mounted state to true after component mounts
  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted) {
    return null
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32" />
        <div className="grid grid-cols-1 gap-6">
          <Skeleton className="h-48" />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-red-500">
        Error loading user data: {error}
      </div>
    )
  }

  // Check subscription status
  const status = userData?.subscription?.status;
  const isActive = typeof status === 'string' && status.toLowerCase() === 'active';
  const hasVariantId = Boolean(userData?.subscription?.variantId);
  const isSubscribed = isActive && hasVariantId;

  // When the user doesn't have an active subscription, show pricing overlay
  if (userData === null || !isSubscribed) {
    return (
      <PricingOverlay isVisible={true} onClose={() => {}} />
    );
  }

  // Normal overview for subscribed users
  return (
    <div className="space-y-6">
      Hello
    </div>
  )
} 