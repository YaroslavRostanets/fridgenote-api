import { Controller, Get, Query, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CityDto, CitySearchQueryDto } from './dto/weather.dto.js';
import { WeatherService } from './weather.service.js';

@ApiTags('weather')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('weather')
export class WeatherController {
  constructor(private readonly weather: WeatherService) {}

  @Get('cities')
  @ApiOperation({ summary: 'Пошук міста для погоди на магніті (Open-Meteo Geocoding, українською)' })
  @ApiOkResponse({ type: CityDto, isArray: true })
  @ApiServiceUnavailableResponse({ description: 'Open-Meteo недоступний' })
  async cities(@Query() { query }: CitySearchQueryDto): Promise<CityDto[]> {
    const results = await this.weather.searchCities(query);
    if (results === null) throw new ServiceUnavailableException('City search is temporarily unavailable');
    return results;
  }
}
