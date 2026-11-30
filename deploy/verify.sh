#!/usr/bin/env bash
# Vérifie le déploiement. À lancer DEPUIS VOTRE ORDINATEUR (pas depuis le serveur) :
#   bash verify.sh translink.tn <IP_DU_SERVEUR>
set -u
DOMAIN="${1:-}"; IP="${2:-}"
[[ -n "$DOMAIN" && -n "$IP" ]] || { echo "Usage : $0 <domaine> <ip_serveur>"; exit 1; }
ok=0; ko=0
check() { if eval "$2" >/dev/null 2>&1; then echo "  OK  $1"; ok=$((ok+1)); else echo "  ÉCHEC  $1"; ko=$((ko+1)); fi; }
closed() { ! timeout 4 bash -c "</dev/tcp/$IP/$1" 2>/dev/null; }   # vrai si le port est fermé

echo "Vérification de $DOMAIN ($IP)"
check "DNS : $DOMAIN pointe vers $IP"       "getent hosts $DOMAIN | grep -q $IP"
check "HTTPS répond (/readyz)"              "curl -fsS --max-time 10 https://$DOMAIN/readyz"
check "HTTP redirige vers HTTPS"            "curl -sI --max-time 10 http://$DOMAIN | grep -qi '^location: https://'"
check "HSTS actif"                          "curl -sI --max-time 10 https://$DOMAIN | grep -qi '^strict-transport-security'"
check "CSP présente"                        "curl -sI --max-time 10 https://$DOMAIN | grep -qi '^content-security-policy'"
check "Port 4000 (API) fermé depuis Internet"        "closed 4000"
check "Port 5432 (PostgreSQL) fermé depuis Internet" "closed 5432"
check "Port 22 (SSH) ouvert"                         "! closed 22"
echo; echo "$ok réussi(s), $ko échec(s)."
echo "À faire aussi à la main : test SSL sur https://www.ssllabs.com/ssltest/ et inscription/connexion sur le site."
exit $((ko > 0))
