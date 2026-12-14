/**
 * Seed the exercise library and workout plans (Admin SDK, bypasses rules).
 *
 *   node scripts/seed-firestore.js                # staging
 *   node scripts/seed-firestore.js --production   # production
 */
const { db, mode, projectId } = require("./admin");

// Production has its own (larger) data set.
const { exercises } = require(mode === "production" ? "./seed-exercises-production" : "./seed-exercises");
const { workoutPlans } = require(mode === "production" ? "./seed-plans-production" : "./seed-plans");

async function seedExercises() {
  console.log("🏋️ Seeding exercises to Firestore...");

  const batch = db.batch();

  exercises.forEach((exercise) => {
    const docRef = db.collection("exercises").doc(exercise.id);
    batch.set(docRef, exercise);
  });

  try {
    await batch.commit();
    console.log(`✅ Successfully seeded ${exercises.length} exercises!`);
  } catch (error) {
    console.error("❌ Error seeding exercises:", error);
    throw error;
  }
}

async function seedPlans() {
  console.log("📋 Seeding workout plans to Firestore...");

  const batch = db.batch();

  workoutPlans.forEach((plan) => {
    const docRef = db.collection("workoutPrograms").doc(plan.id);
    batch.set(docRef, plan);
  });

  try {
    await batch.commit();
    console.log(`✅ Successfully seeded ${workoutPlans.length} workout plans!`);
  } catch (error) {
    console.error("❌ Error seeding workout plans:", error);
    throw error;
  }
}

async function seedFirestore() {
  console.log(`🔥 Seeding ${mode} Firestore...\n`);

  try {
    // Seed exercises first (plans reference exercises)
    await seedExercises();
    console.log("");

    // Then seed workout plans
    await seedPlans();
    console.log("");

    console.log("🎉 Firestore seeding completed successfully!");
    console.log("📊 Collections written:");
    console.log(`  - exercises (${exercises.length})`);
    console.log(`  - workoutPrograms (${workoutPlans.length})`);
    console.log("");
    console.log(
      `🌐 Check your data at: https://console.firebase.google.com/project/${projectId}/firestore`
    );
  } catch (error) {
    console.error("❌ Seeding failed:", error);
    throw error;
  }
}

// Run if called directly
if (require.main === module) {
  seedFirestore()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}

module.exports = { seedFirestore };
