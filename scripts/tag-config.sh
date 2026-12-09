#!/bin/sh
# Netlify runs this on every deploy (see netlify.toml). It copies the
# Google tag IDs from the site's environment variables into
# assets/js/tag-config.js, so IDs can change without a code change.
#
#   GA4_MEASUREMENT_ID   G-XXXXXXXXXX
#   GOOGLE_ADS_ID        AW-XXXXXXXXXX
#   ADS_LABEL_LEAD       the label from the Ads "growth plan request" conversion (primary)
#   ADS_LABEL_BOOKING    the label from the Ads "booked a call" conversion (secondary)
#   META_PIXEL_ID        123456789012345
#   CONSENT_MODE         opt-in (default) or opt-out
set -e
clean() { printf '%s' "$1" | tr -cd 'A-Za-z0-9_-'; }
GA4=$(clean "${GA4_MEASUREMENT_ID:-}")
ADS=$(clean "${GOOGLE_ADS_ID:-}")
LBL=$(clean "${ADS_LABEL_BOOKING:-}")
LEAD=$(clean "${ADS_LABEL_LEAD:-}")
META=$(clean "${META_PIXEL_ID:-}")
MODE=$(clean "${CONSENT_MODE:-opt-in}")
cat > assets/js/tag-config.js <<CFG
/* Written by scripts/tag-config.sh at deploy time. Do not edit by hand. */
window.MKS_TAGS = {
  ga4: "$GA4",
  ads: "$ADS",
  adsBookingLabel: "$LBL",
  adsLeadLabel: "$LEAD",
  metaPixel: "$META",
  consent: "$MODE"
};
CFG
echo "tag-config: ga4=${GA4:-none} ads=${ADS:-none} booking=${LBL:+set} lead=${LEAD:+set} meta=${META:+set} consent=$MODE"
