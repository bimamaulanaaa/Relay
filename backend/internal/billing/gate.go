package billing

// Enforcement helpers. Keeping them here (rather than duplicating logic at
// every handler) so the "what plan is required for X" answer lives in one
// place.

// NextPlanID returns the next-tier plan slug given a current one, or empty
// when there's no upgrade path (they're already on Business). Used in
// 402 responses so the frontend can nudge them toward the right upgrade.
func NextPlanID(current PlanID) PlanID {
	for i, p := range Catalog {
		if p.ID == current && i+1 < len(Catalog) {
			return Catalog[i+1].ID
		}
	}
	return ""
}
