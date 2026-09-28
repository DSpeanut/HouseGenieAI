import http.client
import json
import os
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), '.env'))

HOUSE_TYPES = ('detached', 'semi-detached', 'terraced', 'flat', 'bungalow')

# Rightmove sub-types that count as a flat
FLAT_PROPERTY_TYPES = {'apartment', 'flat', 'ground flat', 'maisonette', 'studio', 'penthouse', 'duplex'}

def get_house_type(property_type):
    """Map a Rightmove sub-type (e.g. 'Semi-Detached Bungalow') to one of HOUSE_TYPES, or None"""
    property_type = (property_type or '').lower()
    if 'bungalow' in property_type:
        return 'bungalow'
    if property_type in FLAT_PROPERTY_TYPES:
        return 'flat'
    if 'terrace' in property_type:
        return 'terraced'
    if 'semi-detached' in property_type:
        return 'semi-detached'
    if 'detached' in property_type:
        return 'detached'
    return None

def matches_count(value, wanted):
    """Check a room count against a wanted count like '3', or '3+' for 3 or more"""
    if not wanted:
        return True
    if value is None:
        return False
    if wanted.endswith('+'):
        return value >= int(wanted[:-1])
    return value == int(wanted)

class RightmovePropertySearch:
    def __init__(self):
        api_key = os.getenv('RAPIDAPI_KEY')
        if not api_key:
            raise ValueError("RAPIDAPI_KEY environment variable is not set")

        self.conn = http.client.HTTPSConnection("uk-real-estate-rightmove.p.rapidapi.com")
        self.headers = {
            'x-rapidapi-key': api_key,
            'x-rapidapi-host': "uk-real-estate-rightmove.p.rapidapi.com"
        }
        
    def get_location_identifier(self, postcode):
        """Get location identifier for a given postcode"""
        try:
            # Remove spaces from postcode for the API request
            formatted_postcode = postcode.replace(" ", "")
            self.conn.request("GET", f"/auto-complete?location={formatted_postcode}", headers=self.headers)
            res = self.conn.getresponse()
            data = res.read()
            
            json_data = json.loads(data.decode('utf-8'))
            
            if json_data['data'] and len(json_data['data']) > 0:
                return json_data['data'][0]['locationIdentifier']
            return None
        except Exception as e:
            print(f"Error getting location identifier: {str(e)}")
            return None
            
    def get_property_data(self, postcode, search_radius=0.5, added_to_site=14):
        """Get property data for a given postcode and search radius"""
        try:
            # First get the location identifier
            location_identifier = self.get_location_identifier(postcode)
            if not location_identifier:
                return None
                
            # Then get property data
            self.conn.request("GET", 
                f"/buy/property-for-sale?identifier={location_identifier}&sort_by=NewestListed&search_radius={search_radius}&added_to_site={added_to_site}", 
                headers=self.headers)
            
            res = self.conn.getresponse()
            property_sale_data = res.read()
            property_sales_json_data = json.loads(property_sale_data.decode('utf-8'))
            
            # Process the property data
            properties = []
            
            if property_sales_json_data['data'] and len(property_sales_json_data['data']) > 0:
                for property_data in property_sales_json_data['data']:
                    property_info = {
                        'price': property_data['price']['amount'],
                        'bedrooms': property_data['bedrooms'],
                        'bathrooms': property_data['bathrooms'],
                        'property_type': property_data['propertySubType']
                    }
                    properties.append(property_info)
                    
            return properties
        except Exception as e:
            print(f"Error getting property data: {str(e)}")
            return None

    def get_market_listings(self, postcode, search_radius=0.5, max_pages=5):
        """Get all current for-sale listings near a postcode, across result pages.
        Returns (properties, total_result_count), or None if the postcode isn't found."""
        try:
            location_identifier = self.get_location_identifier(postcode)
            if not location_identifier:
                return None

            properties = {}
            total_result_count = 0
            for page in range(1, max_pages + 1):
                self.conn.request("GET",
                    f"/buy/property-for-sale?identifier={location_identifier}&sort_by=NewestListed&search_radius={search_radius}&page={page}",
                    headers=self.headers)
                page_json = json.loads(self.conn.getresponse().read().decode('utf-8'))
                total_result_count = page_json.get('totalResultCount') or total_result_count

                page_data = page_json.get('data') or []
                if not page_data:
                    break

                # Featured listings can repeat across pages, so de-duplicate by listing id
                for property_data in page_data:
                    properties[property_data['id']] = {
                        'id': str(property_data['id']),
                        'price': property_data['price']['amount'],
                        'bedrooms': property_data['bedrooms'],
                        'bathrooms': property_data['bathrooms'],
                        'property_type': property_data['propertySubType']
                    }

                if len(properties) >= total_result_count:
                    break

            return list(properties.values()), total_result_count
        except Exception as e:
            print(f"Error getting market listings: {str(e)}")
            return None

    @staticmethod
    def filter_matching(properties, bedrooms=None, bathrooms=None, house_type=None):
        """Keep listings matching bedrooms and bathrooms (e.g. '3' or '5+') and house type (one of HOUSE_TYPES)"""
        return [
            p for p in properties
            if matches_count(p['bedrooms'], bedrooms)
            and matches_count(p['bathrooms'], bathrooms)
            and (not house_type or get_house_type(p['property_type']) == house_type)
        ]

    @staticmethod
    def price_summary(properties):
        prices = [p['price'] for p in properties if p['price']]
        return {
            'count': len(prices),
            'average_price': round(sum(prices) / len(prices)) if prices else None,
            'min_price': min(prices) if prices else None,
            'max_price': max(prices) if prices else None
        }

    def get_average_price(self, postcode, bedrooms=None, bathrooms=None, house_type=None,
                          search_radius=0.5, added_to_site=14):
        """Get the average asking price for recent listings matching bedrooms and house type"""
        properties = self.get_property_data(postcode, search_radius, added_to_site)
        if properties is None:
            return None

        matching = self.filter_matching(properties, bedrooms, bathrooms, house_type)

        return {
            'postcode': postcode,
            'bedrooms': bedrooms,
            'bathrooms': bathrooms,
            'house_type': house_type,
            'total_listings': len(properties),
            **self.price_summary(matching),
            'properties': matching
        }

    def get_market_summary(self, postcode, bedrooms=None, bathrooms=None, house_type=None, search_radius=0.5,
                           property_id=None):
        """Count everything on the market near a postcode, and price listings matching bedrooms and house type.
        If property_id (a Rightmove listing id) is given, return that listing too and leave it out of the comparison."""
        result = self.get_market_listings(postcode, search_radius)
        if result is None:
            return None
        properties, total_on_market = result

        listing = next((p for p in properties if property_id and p['id'] == str(property_id)), None)
        comparables = [p for p in properties if p is not listing]
        matching = self.filter_matching(comparables, bedrooms, bathrooms, house_type)

        return {
            'postcode': postcode,
            'bedrooms': bedrooms,
            'bathrooms': bathrooms,
            'house_type': house_type,
            'search_radius': search_radius,
            'total_on_market': total_on_market,
            'all_listings': self.price_summary(comparables),
            'matching_listings': self.price_summary(matching),
            'listing': listing
        }

# Example usage:
if __name__ == "__main__":
    # Create an instance of the property search
    property_search = RightmovePropertySearch()
    
    # Example search
    postcode = "BR1 5NL"  # This can be user input
    search_radius = 0.5   # This can be user input
    
    # Get property data
    properties = property_search.get_property_data(postcode, search_radius)
    
    if properties:
        print("\nProperty Information:")
        for i, property_info in enumerate(properties, 1):
            print(f"\nProperty {i}:")
            for key, value in property_info.items():
                print(f"{key.replace('_', ' ').title()}: {value}")
    else:
        print("No property data found")