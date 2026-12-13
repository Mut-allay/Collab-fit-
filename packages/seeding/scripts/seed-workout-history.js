/**
 * Seed ~3 weeks of sample workout logs for one existing user (for testing the
 * progress screens).
 *
 *   node scripts/seed-workout-history.js --email someone@example.com [--production]
 */
const { admin, db, auth, getArg, projectId } = require("./admin");

// Exercise data for realistic workouts
const EXERCISES = [
  { id: "squat", name: "Squat", category: "legs" },
  { id: "deadlift", name: "Deadlift", category: "back" },
  { id: "bench-press", name: "Bench Press", category: "chest" },
  { id: "overhead-press", name: "Overhead Press", category: "shoulders" },
  { id: "barbell-row", name: "Barbell Row", category: "back" },
  { id: "pull-ups", name: "Pull-ups", category: "back" },
  { id: "dips", name: "Dips", category: "chest" },
  { id: "lunges", name: "Lunges", category: "legs" },
  { id: "curls", name: "Bicep Curls", category: "arms" },
  { id: "tricep-extensions", name: "Tricep Extensions", category: "arms" },
];

// Generate realistic workout data for 3 weeks
function generateWorkoutHistory() {
  const workouts = [];
  const today = new Date();

  // Generate 3 weeks of data (21 days)
  for (let day = 20; day >= 0; day--) {
    const workoutDate = new Date(today);
    workoutDate.setDate(workoutDate.getDate() - day);

    // Skip some days to create realistic workout patterns (3-4 workouts per week)
    const dayOfWeek = workoutDate.getDay();
    const shouldWorkout = [1, 3, 5, 6].includes(dayOfWeek); // Mon, Wed, Fri, Sat

    if (shouldWorkout && Math.random() > 0.2) {
      // 80% chance of working out on workout days
      const workout = generateWorkout(workoutDate, day);
      workouts.push(workout);
    }
  }

  return workouts;
}

function generateWorkout(date, dayOffset) {
  const startTime = new Date(date);
  startTime.setHours(8 + Math.floor(Math.random() * 4)); // 8 AM to 12 PM
  startTime.setMinutes(Math.floor(Math.random() * 60));

  const duration = 45 + Math.floor(Math.random() * 30); // 45-75 minutes
  const endTime = new Date(startTime.getTime() + duration * 60000);

  // Progressive overload - weights increase over time
  const baseWeight = 100 + dayOffset * 2; // Gradual weight increase
  const baseReps = 8 + Math.floor(Math.random() * 4); // 8-12 reps

  const exercises = [];
  const exerciseCount = 4 + Math.floor(Math.random() * 3); // 4-6 exercises per workout

  // Select random exercises for this workout
  const selectedExercises = EXERCISES.sort(() => 0.5 - Math.random()).slice(
    0,
    exerciseCount
  );

  let totalVolume = 0;

  selectedExercises.forEach((exercise, index) => {
    const sets = 3 + Math.floor(Math.random() * 2); // 3-4 sets
    const weight = Math.max(
      20,
      baseWeight - index * 10 + Math.floor(Math.random() * 20)
    );
    const reps = baseReps + Math.floor(Math.random() * 4) - 2; // Variation in reps

    const exerciseSets = [];
    for (let set = 1; set <= sets; set++) {
      const setWeight = weight + Math.floor(Math.random() * 10) - 5; // Small variation per set
      const setReps = reps + Math.floor(Math.random() * 3) - 1; // Small variation per set

      exerciseSets.push({
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        setNumber: set,
        weight: Math.max(10, setWeight),
        reps: Math.max(1, setReps),
        completed: true,
      });

      totalVolume += setWeight * setReps;
    }

    exercises.push(...exerciseSets);
  });

  return {
    userId: null, // set to the real UID before writing
    workoutPlanId: "beginner-strength",
    phaseId: "day-1",
    phaseName: "Strength Training",
    startTime: startTime,
    endTime: endTime,
    sets: exercises,
    totalVolume: totalVolume,
    duration: duration,
  };
}

async function findUserId(email) {
  try {
    const user = await auth.getUserByEmail(email);
    console.log(`✅ Found user ${user.email} (${user.uid})`);
    return user.uid;
  } catch (error) {
    if (error.code === "auth/user-not-found") {
      throw new Error(`No user with email ${email}. Sign up in the app first.`);
    }
    throw error;
  }
}

async function seedWorkoutHistory(email) {
  console.log(`🏋️ Seeding workout history for ${email}...\n`);

  try {
    const actualUserId = await findUserId(email);

    // Generate workout history
    const workouts = generateWorkoutHistory();

    console.log(`📊 Generated ${workouts.length} workouts over 3 weeks`);

    // Add workouts to Firestore
    const batch = db.batch();
    let successCount = 0;

    for (const workout of workouts) {
      // Update userId to actual user ID
      workout.userId = actualUserId;

      const workoutRef = db
        .collection("workoutLogs")
        .doc(`${actualUserId}_${workout.startTime.getTime()}`);
      batch.set(workoutRef, {
        ...workout,
        startTime: admin.firestore.Timestamp.fromDate(workout.startTime),
        endTime: admin.firestore.Timestamp.fromDate(workout.endTime),
        createdAt: admin.firestore.Timestamp.now(),
      });
      successCount++;
    }

    await batch.commit();

    console.log(`✅ Successfully seeded ${successCount} workout logs`);
    console.log(
      `📅 Date range: ${workouts[0].startTime.toLocaleDateString()} to ${workouts[workouts.length - 1].startTime.toLocaleDateString()}`
    );
    console.log(
      `💪 Total volume: ${workouts.reduce((sum, w) => sum + w.totalVolume, 0).toLocaleString()} lbs`
    );
    console.log(
      `⏱️ Total time: ${workouts.reduce((sum, w) => sum + w.duration, 0)} minutes`
    );

    console.log(
      `\n🌐 Check your data at: https://console.firebase.google.com/project/${projectId}/firestore`
    );
  } catch (error) {
    console.error("❌ Error seeding workout history:", error.message);
    throw error;
  }
}

if (require.main === module) {
  const email = getArg("email");
  if (!email) {
    console.error("Usage: node scripts/seed-workout-history.js --email <email> [--production]");
    process.exit(1);
  }
  seedWorkoutHistory(email)
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}

module.exports = { seedWorkoutHistory };
