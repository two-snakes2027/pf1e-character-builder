#!/bin/sh
# Every suite, plus the mutation runs that prove each suite can fail.
set -e
echo "=== engine ==="; node engine_tests.js
echo "=== import ==="; node import_tests.js
echo "=== server ==="; node server_tests.js
echo "=== class tables ==="; node class_table_tests.js
echo "=== local drafts ==="; node storage_tests.js
echo "=== level up ==="; node levelup_tests.js
echo "=== sheet ==="; node sheet_tests.js
echo "=== rules text ==="; node text_tests.js
echo "=== daily uses ==="; node uses_tests.js
echo "=== powers by level ==="; node powers_tests.js
echo "=== bard and druid ==="; node bard_druid_tests.js
echo "=== barbarian and alchemist ==="; node barb_alch_tests.js
echo "=== sorcerer ==="; node sorcerer_tests.js
echo "=== multiclass ==="; node multiclass_tests.js
echo "=== other classes ==="; node other_classes_tests.js
echo "=== subdomains and schools ==="; node subschool_tests.js
echo "=== eidolon ==="; node eidolon_tests.js
echo "=== human favored class ==="; node favored_tests.js
echo "=== arduin roll ==="; node arduin_tests.js
echo
echo "=== mutation checks (each MUST fail) ==="
for m in bab save mod crit skillrank hp ac bonusspells pointbuy nooverride noarchetype; do
  if node engine_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! engine --mutate=$m PASSED — that formula is not covered"; exit 1
  else echo "  ok engine --mutate=$m fails as it should"; fi
done
for m in nostats nospells noskillranks notseized dropgear dropard weaponmatch nomagic allstatus; do
  if node import_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! import --mutate=$m PASSED — that mapping is not covered"; exit 1
  else echo "  ok import --mutate=$m fails as it should"; fi
done
for m in nohusk noscope; do
  if node storage_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! storage --mutate=$m PASSED — that draft rule is not covered"; exit 1
  else echo "  ok storage --mutate=$m fails as it should"; fi
done
for m in spd known prof skills saves feature; do
  if node class_table_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! class table --mutate=$m PASSED — that table is not covered"; exit 1
  else echo "  ok class table --mutate=$m fails as it should"; fi
done
for m in order undo identity dupes choices switches block; do
  if node levelup_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! level up --mutate=$m PASSED — that rule is not covered"; exit 1
  else echo "  ok level up --mutate=$m fails as it should"; fi
done
for m in leak; do
  if node sheet_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! sheet --mutate=$m PASSED — that secrecy rule is not covered"; exit 1
  else echo "  ok sheet --mutate=$m fails as it should"; fi
done
for m in keep over nopowers; do
  if node uses_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! uses --mutate=$m PASSED — that daily-use rule is not covered"; exit 1
  else echo "  ok uses --mutate=$m fails as it should"; fi
done
for m in cut flat; do
  if node text_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! text --mutate=$m PASSED — shortened or run-together text is not noticed"; exit 1
  else echo "  ok text --mutate=$m fails as it should"; fi
done
for m in early dc silent nototals; do
  if node powers_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! powers --mutate=$m PASSED — that rule is not covered"; exit 1
  else echo "  ok powers --mutate=$m fails as it should"; fi
done
for m in urban versatile onlyone noknow; do
  if node bard_druid_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! bard/druid --mutate=$m PASSED — that rule is not covered"; exit 1
  else echo "  ok bard/druid --mutate=$m fails as it should"; fi
done
for m in noswift noresist nobombs nocraft noclimb noferal; do
  if node barb_alch_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! barbarian/alchemist --mutate=$m PASSED — that rule is not covered"; exit 1
  else echo "  ok barbarian/alchemist --mutate=$m fails as it should"; fi
done
for m in nosubs nospells noslot nobond noeschew; do
  if node sorcerer_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! sorcerer --mutate=$m PASSED — that rule is not covered"; exit 1
  else echo "  ok sorcerer --mutate=$m fails as it should"; fi
done
for m in noowner noholders; do
  if node multiclass_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! multiclass --mutate=$m PASSED — that rule is not covered"; exit 1
  else echo "  ok multiclass --mutate=$m fails as it should"; fi
done
for m in nofamiliar nodaily noschool nofree noclaws notext nofoes nooracle; do
  if node other_classes_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! other classes --mutate=$m PASSED — that rule is not covered"; exit 1
  else echo "  ok other classes --mutate=$m fails as it should"; fi
done
for m in keepold noclash anyspell nopowers; do
  if node subschool_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! subdomain/school --mutate=$m PASSED — that rule is not covered"; exit 1
  else echo "  ok subdomain/school --mutate=$m fails as it should"; fi
done
for m in nofree norules nocost nosmall; do
  if node eidolon_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! eidolon --mutate=$m PASSED — that rule is not covered"; exit 1
  else echo "  ok eidolon --mutate=$m fails as it should"; fi
done
for m in noeffects anylevel nocount noundo; do
  if node favored_tests.js --mutate="$m" >/dev/null 2>&1; then
    echo "  !! favored class --mutate=$m PASSED — that rule is not covered"; exit 1
  else echo "  ok favored class --mutate=$m fails as it should"; fi
done
echo
echo "All suites pass and every mutation is caught."
