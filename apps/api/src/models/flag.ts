import mongoose from "mongoose"

const Schema = mongoose.Schema

export interface IFlag {
    key: string
    enabled: boolean
    updatedAt: Date
    updatedBy: string | null
}

const FlagSchema = new Schema<IFlag>(
    {
        key: { type: String, required: true, unique: true },
        enabled: { type: Boolean, required: true, default: false },
        // Set explicitly (not via timestamps) so seeding never touches an existing row's value.
        updatedAt: { type: Date, required: true, default: () => new Date() },
        updatedBy: { type: String, default: null },
    },
    { collection: "flags" },
)

export const FlagModel = mongoose.model<IFlag>("Flag", FlagSchema)
