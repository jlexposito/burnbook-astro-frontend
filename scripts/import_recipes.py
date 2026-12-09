from argparse import ArgumentParser
from pathlib import Path
from string import Template
from urllib.parse import urljoin

import re
import requests
import shutil
import unicodedata
import yaml

def remove_non_ascii_normalized(string: str) -> str:
	normalized = unicodedata.normalize('NFD', string)
	return normalized.encode('ascii', 'ignore').decode('utf8').casefold()

def slugify(s):
	s = remove_non_ascii_normalized(s)
	s = s.lower().strip()
	s = re.sub(r'[^\w\s-]', '', s)
	s = re.sub(r'[\s_-]+', '-', s)
	s = re.sub(r'^-+|-+$', '', s)
	return s


class Logger:
	def __init__(self, verbose=False):
		self.verbose = verbose

	def log(self, msg, level='success'):
		if level == 'info':
			msg = f'[*] {msg}'
		elif level == 'error':
			msg = f'[!] {msg}'
		else:
			msg = f'[+] {msg}'

		if self.verbose:
			print(msg)
		elif level != 'info':
			print(msg)

	def info(self, msg):
		self.log(msg, level='info')

	def success(self, msg):
		self.log(msg, level='success')

	def error(self, msg):
		self.log(msg, level='error')



tpl = """\
---
${frontmatter}\
---
${content}
"""

API = 'https://burnbookapi.fauno.nl/'
# Seconds to wait for the API before giving up (no timeout = CI can hang for hours)
REQUEST_TIMEOUT = 60

def get_recipes(logger):
	url = urljoin(API, '/recipes/')
	response = requests.get(url, timeout=REQUEST_TIMEOUT)
	if response.status_code == 200:
		return response.json()
	else:
		logger.error(f'Failed to fetch recipes from API. Using {url}')
		logger.info(f'Request failed with status code {response.status_code}')
		logger.info(f'Response {response.text}')
		exit(2)

def cleanup_output_folder(output_folder, logger):
	if output_folder.exists():
		shutil.rmtree(output_folder)
		logger.success(f'Successfully removed all files in {output_folder}')
	else:
		logger.info(f'Output folder {output_folder} does not exist, skipping cleanup')

def run():
	parser = ArgumentParser(
		prog='JSON2Md',
		description='Converts json objects to markdown',
	)
	parser.add_argument(
		"--output-dir",
		type=lambda p: Path(p).absolute(),
		default=Path(__file__).absolute().parent / "output",
		help="Path to the output directory",
	)
	parser.add_argument(
		'--dirty',
		action='store_true',
		help='Keep old files in output directory before writing to it'
	)
	parser.add_argument(
		'--verbose',
		action='store_true',
		help='Verbose output'
	)
	args = parser.parse_args()
	logger = Logger(args.verbose)

	output_folder = args.output_dir
	logger.info(f'Output folder: {output_folder}')

	# Fetch before deleting anything: if the API is down or returns nothing,
	# the existing recipes stay in place.
	recipes = get_recipes(logger)
	if not recipes:
		logger.error('The API returned no recipes: keeping the existing files')
		exit(2)

	if not args.dirty:
		cleanup_output_folder(output_folder, logger)

	output_folder.mkdir(exist_ok=True)
	logger.success('Successfully created the output directory')

	template = Template(tpl)

	for recipe in recipes:
		# Remove instructions and add it as the body
		content = recipe.get('instructions')
		title = recipe.get('title', '')
		del recipe['instructions']

		# Recursively clean data and normalize ingredient quantities
		def clean_data(obj):
			if isinstance(obj, dict):
				cleaned_dict = {}
				for k, v in obj.items():
					# If we are looking at an ingredient item, ensure quantity is a string and defaults to '1' if null/empty
					if k == "quantity":
						if v is None or str(v).strip() == "":
							cleaned_dict[k] = '1'
						else:
							cleaned_dict[k] = str(v).strip()
					else:
						cleaned_dict[k] = clean_data(v)
				return cleaned_dict
			elif isinstance(obj, list):
				return [clean_data(item) for item in obj]
			elif isinstance(obj, str):
				return obj.replace("\xa0", " ").strip()
			return obj

		cleaned_recipe = clean_data(recipe)

		frontmatter = yaml.dump(cleaned_recipe, default_flow_style=False, allow_unicode=True)

		markdown = template.substitute(
			frontmatter=frontmatter,
			content=content,
		)
		slug = slugify(title)
		filename = f'{slug}.md'
		file_path = output_folder.joinpath(filename)
		logger.info(f'Output path: {file_path}')

		with open(file_path, 'w', encoding='utf-8') as f:
			f.write(markdown)

	logger.success(f'✓ {len(recipes)} recipes successfully imported')


if __name__ == '__main__':
	run()
