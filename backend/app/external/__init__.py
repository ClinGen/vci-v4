"""Data from outside services (Allele Registry, gnomAD, Ensembl VEP, ClinGen LDH, ClinVar).

The browser asks our API, and the API asks the service. Each service gets a module here that
builds its URLs from checked input, so the API never fetches an address a visitor chose.
Responses are cached in the external_responses table (cache.py).
"""
