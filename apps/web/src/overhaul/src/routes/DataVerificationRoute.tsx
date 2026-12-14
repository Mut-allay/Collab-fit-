import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { XCircle, Target, Calendar } from "lucide-react";
import { useDataVerification } from "@/hooks/useDataVerification";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { VerificationHeader } from "@/components/verification/VerificationHeader";
import { VerificationResultCard } from "@/components/verification/VerificationResultCard";
import { VerificationDetailsCard } from "@/components/verification/VerificationDetailsCard";

export default function DataVerificationRoute() {
  const { result, loading, error, runVerification } = useDataVerification();

  return (
    <div className="overhaul dark min-h-screen bg-background text-on-surface relative">

      <div className="relative z-10 container mx-auto p-6 max-w-4xl">
      <VerificationHeader />

      <div className="mb-6 text-center">
        <Button onClick={runVerification} disabled={loading} size="lg" className="font-body">
          {loading ? "Verifying..." : "Run Verification"}
        </Button>
      </div>

      {loading && <LoadingSpinner message="Checking Firestore data..." />}

      {error && (
        <Card className="mb-6 border-error/30">
          <CardHeader>
            <CardTitle className="text-error flex items-center gap-2 font-body">
              <XCircle className="h-5 w-5" />
              Verification Error
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-on-surface-variant font-body">{error}</p>
            <p className="text-sm text-on-surface-variant mt-2 font-body">
              This could be due to Firestore permissions. Ensure you are logged in and your security rules allow reads to these public collections.
            </p>
          </CardContent>
        </Card>
      )}

      {result && (
        <div className="space-y-6">
          <VerificationResultCard result={result} />
          <VerificationDetailsCard
            title="Exercises"
            Icon={Target}
            count={result.exercises.count}
            success={result.exercises.success}
            expected="(Expected: 10+)"
            samples={result.exercises.samples}
          />
          <VerificationDetailsCard
            title="Workout Programs"
            Icon={Calendar}
            count={result.workoutPrograms.count}
            success={result.workoutPrograms.success}
            expected="(Expected: 3+)"
            samples={result.workoutPrograms.samples}
          />
        </div>
      )}
      </div>
    </div>
  );
}
