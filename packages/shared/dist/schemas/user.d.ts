import { z } from "zod";
export declare const UserRoleSchema: z.ZodEnum<["user", "trainer", "admin"]>;
export declare const UserSchema: z.ZodObject<{
    uid: z.ZodString;
    email: z.ZodString;
    displayName: z.ZodOptional<z.ZodString>;
    photoURL: z.ZodOptional<z.ZodString>;
    role: z.ZodDefault<z.ZodEnum<["user", "trainer", "admin"]>>;
    goal: z.ZodOptional<z.ZodEnum<["weight_loss", "muscle_gain", "strength", "endurance", "general_fitness"]>>;
    activityLevel: z.ZodOptional<z.ZodEnum<["sedentary", "lightly_active", "moderately_active", "very_active", "extremely_active"]>>;
    age: z.ZodOptional<z.ZodNumber>;
    gender: z.ZodOptional<z.ZodEnum<["male", "female", "other", "prefer_not_to_say"]>>;
    height: z.ZodOptional<z.ZodNumber>;
    weight: z.ZodOptional<z.ZodNumber>;
    targetWeight: z.ZodOptional<z.ZodNumber>;
    fitnessExperience: z.ZodOptional<z.ZodEnum<["beginner", "intermediate", "advanced"]>>;
    workoutDaysPerWeek: z.ZodOptional<z.ZodNumber>;
    workoutDuration: z.ZodOptional<z.ZodNumber>;
    equipment: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    injuries: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    dateOfBirth: z.ZodOptional<z.ZodString>;
    weeklyDistanceGoalKm: z.ZodOptional<z.ZodNumber>;
    notificationPrefs: z.ZodOptional<z.ZodObject<{
        dailyMotivation: z.ZodBoolean;
        weeklySummary: z.ZodBoolean;
        runReminders: z.ZodBoolean;
    }, "strip", z.ZodTypeAny, {
        dailyMotivation: boolean;
        weeklySummary: boolean;
        runReminders: boolean;
    }, {
        dailyMotivation: boolean;
        weeklySummary: boolean;
        runReminders: boolean;
    }>>;
    joinCode: z.ZodOptional<z.ZodString>;
    selectedPlanId: z.ZodOptional<z.ZodString>;
    planSelectedAt: z.ZodOptional<z.ZodDate>;
    teamId: z.ZodOptional<z.ZodString>;
    companyId: z.ZodOptional<z.ZodString>;
    department: z.ZodOptional<z.ZodString>;
    googleFitConnected: z.ZodDefault<z.ZodBoolean>;
    googleFitLastSync: z.ZodOptional<z.ZodDate>;
    onboardingCompleted: z.ZodDefault<z.ZodBoolean>;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
}, "strip", z.ZodTypeAny, {
    uid: string;
    email: string;
    role: "user" | "trainer" | "admin";
    googleFitConnected: boolean;
    onboardingCompleted: boolean;
    createdAt: Date;
    updatedAt: Date;
    displayName?: string | undefined;
    photoURL?: string | undefined;
    goal?: "weight_loss" | "muscle_gain" | "strength" | "endurance" | "general_fitness" | undefined;
    activityLevel?: "sedentary" | "lightly_active" | "moderately_active" | "very_active" | "extremely_active" | undefined;
    age?: number | undefined;
    gender?: "male" | "female" | "other" | "prefer_not_to_say" | undefined;
    height?: number | undefined;
    weight?: number | undefined;
    targetWeight?: number | undefined;
    fitnessExperience?: "beginner" | "intermediate" | "advanced" | undefined;
    workoutDaysPerWeek?: number | undefined;
    workoutDuration?: number | undefined;
    equipment?: string[] | undefined;
    injuries?: string[] | undefined;
    dateOfBirth?: string | undefined;
    weeklyDistanceGoalKm?: number | undefined;
    notificationPrefs?: {
        dailyMotivation: boolean;
        weeklySummary: boolean;
        runReminders: boolean;
    } | undefined;
    joinCode?: string | undefined;
    selectedPlanId?: string | undefined;
    planSelectedAt?: Date | undefined;
    teamId?: string | undefined;
    companyId?: string | undefined;
    department?: string | undefined;
    googleFitLastSync?: Date | undefined;
}, {
    uid: string;
    email: string;
    createdAt: Date;
    updatedAt: Date;
    displayName?: string | undefined;
    photoURL?: string | undefined;
    role?: "user" | "trainer" | "admin" | undefined;
    goal?: "weight_loss" | "muscle_gain" | "strength" | "endurance" | "general_fitness" | undefined;
    activityLevel?: "sedentary" | "lightly_active" | "moderately_active" | "very_active" | "extremely_active" | undefined;
    age?: number | undefined;
    gender?: "male" | "female" | "other" | "prefer_not_to_say" | undefined;
    height?: number | undefined;
    weight?: number | undefined;
    targetWeight?: number | undefined;
    fitnessExperience?: "beginner" | "intermediate" | "advanced" | undefined;
    workoutDaysPerWeek?: number | undefined;
    workoutDuration?: number | undefined;
    equipment?: string[] | undefined;
    injuries?: string[] | undefined;
    dateOfBirth?: string | undefined;
    weeklyDistanceGoalKm?: number | undefined;
    notificationPrefs?: {
        dailyMotivation: boolean;
        weeklySummary: boolean;
        runReminders: boolean;
    } | undefined;
    joinCode?: string | undefined;
    selectedPlanId?: string | undefined;
    planSelectedAt?: Date | undefined;
    teamId?: string | undefined;
    companyId?: string | undefined;
    department?: string | undefined;
    googleFitConnected?: boolean | undefined;
    googleFitLastSync?: Date | undefined;
    onboardingCompleted?: boolean | undefined;
}>;
export declare const TrainerProfileSchema: z.ZodObject<{
    userId: z.ZodString;
    bio: z.ZodOptional<z.ZodString>;
    certifications: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    clientCount: z.ZodDefault<z.ZodNumber>;
    status: z.ZodDefault<z.ZodEnum<["active", "inactive", "pending"]>>;
    specialties: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    yearsExperience: z.ZodOptional<z.ZodNumber>;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
}, "strip", z.ZodTypeAny, {
    status: "active" | "inactive" | "pending";
    createdAt: Date;
    updatedAt: Date;
    userId: string;
    certifications: string[];
    clientCount: number;
    specialties: string[];
    bio?: string | undefined;
    yearsExperience?: number | undefined;
}, {
    createdAt: Date;
    updatedAt: Date;
    userId: string;
    status?: "active" | "inactive" | "pending" | undefined;
    bio?: string | undefined;
    certifications?: string[] | undefined;
    clientCount?: number | undefined;
    specialties?: string[] | undefined;
    yearsExperience?: number | undefined;
}>;
export declare const UserProfileUpdateSchema: z.ZodObject<{
    displayName: z.ZodOptional<z.ZodString>;
    avatarUrl: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    displayName?: string | undefined;
    avatarUrl?: string | undefined;
}, {
    displayName?: string | undefined;
    avatarUrl?: string | undefined;
}>;
export declare const TrainerProfileUpdateSchema: z.ZodObject<{
    bio: z.ZodOptional<z.ZodString>;
    certifications: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    specialties: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    yearsExperience: z.ZodOptional<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    bio?: string | undefined;
    certifications?: string[] | undefined;
    specialties?: string[] | undefined;
    yearsExperience?: number | undefined;
}, {
    bio?: string | undefined;
    certifications?: string[] | undefined;
    specialties?: string[] | undefined;
    yearsExperience?: number | undefined;
}>;
export type User = z.infer<typeof UserSchema>;
export type TrainerProfile = z.infer<typeof TrainerProfileSchema>;
export type UserRole = z.infer<typeof UserRoleSchema>;
export type UserProfileUpdate = z.infer<typeof UserProfileUpdateSchema>;
export type TrainerProfileUpdate = z.infer<typeof TrainerProfileUpdateSchema>;
//# sourceMappingURL=user.d.ts.map